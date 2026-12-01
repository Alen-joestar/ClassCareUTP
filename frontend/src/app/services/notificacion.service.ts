import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, forkJoin, map, switchMap, tap, throwError } from 'rxjs';
import { Notificacion, SuscripcionAula } from '../models/notificacion.model';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class NotificacionService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = '/api/notificaciones';

  readonly notificaciones = signal<Notificacion[]>([]);
  readonly noLeidas = signal(0);
  readonly aulasSeguidas = signal<SuscripcionAula[]>([]);

  cargar(): Observable<void> {
    return this.conSesionReal(() => forkJoin({
      notificaciones: this.http.get<Notificacion[]>(this.apiUrl),
      noLeidas: this.http.get<{ total: number }>(`${this.apiUrl}/no-leidas`)
    })).pipe(
      tap(respuesta => {
        this.notificaciones.set(respuesta.notificaciones);
        this.noLeidas.set(respuesta.noLeidas.total);
      }),
      map((): void => undefined)
    );
  }

  cargarAulasSeguidas(): Observable<SuscripcionAula[]> {
    return this.conSesionReal(() =>
      this.http.get<SuscripcionAula[]>(`${this.apiUrl}/aulas-seguidas`)
    ).pipe(tap(aulas => this.aulasSeguidas.set(aulas)));
  }

  guardarAulasSeguidas(aulaIds: number[]): Observable<SuscripcionAula[]> {
    return this.conSesionReal(() =>
      this.http.put<SuscripcionAula[]>(`${this.apiUrl}/aulas-seguidas`, { aulaIds })
    ).pipe(tap(aulas => this.aulasSeguidas.set(aulas)));
  }

  escuchar(): Observable<void> {
    return this.authService.asegurarTokenReal().pipe(
      switchMap(sesion => {
        if (!sesion) {
          return throwError(() => new Error('Inicia sesión para recibir notificaciones.'));
        }

        return new Observable<void>(subscriber => {
          const controller = new AbortController();
          const conectar = async (): Promise<void> => {
            const response = await fetch(`${this.apiUrl}/stream`, {
              headers: {
                Accept: 'text/event-stream',
                Authorization: `Bearer ${sesion.token}`
              },
              signal: controller.signal,
              cache: 'no-store'
            });
            if (!response.ok) {
              throw new Error(`No se pudo abrir la conexión de notificaciones (HTTP ${response.status}).`);
            }
            if (!response.body) {
              throw new Error('El navegador no pudo abrir el flujo de notificaciones.');
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            try {
              while (!controller.signal.aborted) {
                const { done, value } = await reader.read();
                buffer += decoder.decode(value, { stream: !done })
                  .replace(/\r\n/g, '\n')
                  .replace(/\r/g, '\n');

                let separador = buffer.indexOf('\n\n');
                while (separador >= 0) {
                  const evento = buffer.slice(0, separador);
                  buffer = buffer.slice(separador + 2);
                  if (evento.split('\n').some(linea =>
                    linea.startsWith('event:') && linea.slice(6).trim() === 'notificacion'
                  )) {
                    subscriber.next();
                  }
                  separador = buffer.indexOf('\n\n');
                }

                if (done) {
                  subscriber.complete();
                  return;
                }
              }
            } finally {
              reader.releaseLock();
            }
          };

          void conectar().catch(error => {
            if (!controller.signal.aborted) {
              subscriber.error(error);
            }
          });
          return () => controller.abort();
        });
      })
    );
  }

  marcarLeida(id: number): Observable<Notificacion> {
    return this.conSesionReal(() =>
      this.http.patch<Notificacion>(`${this.apiUrl}/${id}/leer`, null)
    ).pipe(tap(actualizada => {
      this.notificaciones.update(lista =>
        lista.map(item => item.id === actualizada.id ? actualizada : item)
      );
      this.noLeidas.update(total => Math.max(0, total - 1));
    }));
  }

  marcarTodasLeidas(): Observable<void> {
    return this.conSesionReal(() =>
      this.http.patch<void>(`${this.apiUrl}/leer-todas`, null)
    ).pipe(tap(() => {
      this.notificaciones.update(lista => lista.map(item => ({ ...item, leida: true })));
      this.noLeidas.set(0);
    }));
  }

  private conSesionReal<T>(solicitud: () => Observable<T>): Observable<T> {
    return this.authService.asegurarTokenReal().pipe(
      switchMap(sesion => sesion
        ? solicitud()
        : throwError(() => new Error('Inicia sesión para usar las notificaciones.')))
    );
  }
}
