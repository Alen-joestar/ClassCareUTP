import { DatePipe } from '@angular/common';
import { Component, NgZone, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { Subscription, firstValueFrom } from 'rxjs';
import { Aula } from '../../aula/aula.model';
import { AulaService } from '../../aula/aula.service';
import { Notificacion } from '../../models/notificacion.model';
import { AuthService } from '../../services/auth.service';
import { NotificacionService } from '../../services/notificacion.service';

type PanelNotificaciones = 'notificaciones' | 'aulas';

@Component({
  selector: 'app-notification-center',
  standalone: true,
  imports: [DatePipe, MatIconModule],
  templateUrl: './notification-center.component.html',
  styleUrl: './notification-center.component.scss'
})
export class NotificationCenterComponent implements OnDestroy, OnInit {
  private readonly aulaService = inject(AulaService);
  private readonly authService = inject(AuthService);
  private readonly zone = inject(NgZone);
  private readonly notificacionService = inject(NotificacionService);
  private readonly router = inject(Router);

  readonly abierto = signal(false);
  readonly panel = signal<PanelNotificaciones>('notificaciones');
  readonly aulas = signal<Aula[]>([]);
  readonly aulasSeleccionadas = signal<number[]>([]);
  readonly busquedaAulas = signal('');
  readonly aulasFiltradas = computed(() => {
    const query = this.normalizar(this.busquedaAulas());
    if (!query) {
      return this.aulas();
    }

    return this.aulas().filter(aula =>
      this.normalizar(`${aula.codigo} ${aula.ubicacion}`).includes(query)
    );
  });
  readonly cargandoAulas = signal(false);
  readonly guardandoAulas = signal(false);
  readonly error = signal<string | null>(null);
  readonly notificaciones = this.notificacionService.notificaciones;
  readonly noLeidas = this.notificacionService.noLeidas;
  private sondeo: ReturnType<typeof setInterval> | null = null;
  private reintentoConexion: ReturnType<typeof setTimeout> | null = null;
  private conexionNotificaciones: Subscription | null = null;

  ngOnInit(): void {
    if (this.authService.autenticado()) {
      this.cargarNotificaciones();
      this.conectarNotificaciones();
      this.zone.runOutsideAngular(() => {
        this.sondeo = setInterval(() => {
          if (this.authService.autenticado()) {
            this.zone.run(() => this.cargarNotificaciones());
            this.conectarNotificaciones();
          }
        }, 30_000);
      });
    }
  }

  ngOnDestroy(): void {
    if (this.sondeo !== null) {
      clearInterval(this.sondeo);
    }
    if (this.reintentoConexion !== null) {
      clearTimeout(this.reintentoConexion);
    }
    this.conexionNotificaciones?.unsubscribe();
  }

  alternarPanel(): void {
    this.abierto.update(abierto => !abierto);
    if (this.abierto()) {
      this.panel.set('notificaciones');
      this.cargarNotificaciones();
    }
  }

  mostrarAulasSeguidas(): void {
    this.panel.set('aulas');
    this.error.set(null);
    if (this.aulas().length > 0) {
      this.cargarSuscripciones();
      return;
    }

    this.cargandoAulas.set(true);
    Promise.all([
      this.aulaService.listar(),
      firstValueFrom(this.notificacionService.cargarAulasSeguidas())
    ]).then(([aulas, seguidas]) => {
      this.aulas.set(aulas);
      this.aulasSeleccionadas.set((seguidas ?? []).map(aula => aula.aulaId));
    }).catch(error => {
      this.error.set(this.mensajeError(error));
    }).finally(() => this.cargandoAulas.set(false));
  }

  cambiarSeleccion(aulaId: number, event: Event): void {
    const seleccionada = (event.target as HTMLInputElement).checked;
    this.aulasSeleccionadas.update(ids => seleccionada
      ? [...new Set([...ids, aulaId])]
      : ids.filter(id => id !== aulaId)
    );
  }

  buscarAulas(event: Event): void {
    this.busquedaAulas.set((event.target as HTMLInputElement).value);
  }

  guardarSuscripciones(): void {
    this.guardandoAulas.set(true);
    this.error.set(null);
    this.notificacionService.guardarAulasSeguidas(this.aulasSeleccionadas()).subscribe({
      next: aulas => {
        this.aulasSeleccionadas.set(aulas.map(aula => aula.aulaId));
        this.panel.set('notificaciones');
        this.guardandoAulas.set(false);
      },
      error: error => {
        this.error.set(this.mensajeError(error));
        this.guardandoAulas.set(false);
      }
    });
  }

  abrirNotificacion(notificacion: Notificacion): void {
    this.abierto.set(false);
    if (!notificacion.leida) {
      this.notificacionService.marcarLeida(notificacion.id).subscribe({
        error: error => this.error.set(this.mensajeError(error))
      });
    }
    void this.router.navigate(['/reportes', notificacion.reporteId]);
  }

  marcarTodasLeidas(): void {
    this.notificacionService.marcarTodasLeidas().subscribe({
      error: error => this.error.set(this.mensajeError(error))
    });
  }

  iconoNotificacion(tipo: Notificacion['tipo']): string {
    switch (tipo) {
      case 'NUEVO_REPORTE':
        return 'report_problem';
      case 'ATENCION_INICIADA':
        return 'engineering';
      case 'INCIDENCIA_RESUELTA':
        return 'task_alt';
      default:
        return 'notifications';
    }
  }

  private cargarNotificaciones(): void {
    this.error.set(null);
    this.notificacionService.cargar().subscribe({
      error: error => this.error.set(this.mensajeError(error))
    });
  }

  private conectarNotificaciones(): void {
    if (!this.authService.autenticado() || this.conexionNotificaciones?.closed === false) {
      return;
    }

    this.conexionNotificaciones = this.notificacionService.escuchar().subscribe({
      next: () => this.zone.run(() => this.cargarNotificaciones()),
      error: error => this.zone.run(() => {
        this.conexionNotificaciones = null;
        this.error.set(
          `Conexión en tiempo real interrumpida; se intentará reconectar. ${this.mensajeError(error)}`
        );
        this.programarReconexion();
      }),
      complete: () => this.zone.run(() => {
        this.conexionNotificaciones = null;
        this.programarReconexion();
      })
    });
  }

  private programarReconexion(): void {
    if (!this.authService.autenticado() || this.reintentoConexion !== null) {
      return;
    }

    this.reintentoConexion = setTimeout(() => {
      this.reintentoConexion = null;
      this.error.set(null);
      this.conectarNotificaciones();
    }, 5000);
  }

  private cargarSuscripciones(): void {
    this.cargandoAulas.set(true);
    this.notificacionService.cargarAulasSeguidas().subscribe({
      next: aulas => this.aulasSeleccionadas.set(aulas.map(aula => aula.aulaId)),
      error: error => {
        this.error.set(this.mensajeError(error));
        this.cargandoAulas.set(false);
      },
      complete: () => this.cargandoAulas.set(false)
    });
  }

  private mensajeError(error: unknown): string {
    return error instanceof Error
      ? error.message
      : 'No se pudieron cargar las notificaciones. Intenta nuevamente.';
  }

  private normalizar(valor: string): string {
    return valor
      .trim()
      .toLocaleLowerCase('es')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
}
