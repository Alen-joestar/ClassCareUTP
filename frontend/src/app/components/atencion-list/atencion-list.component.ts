import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Atencion, EstadoAtencion, ReportePendienteAsignacion, TipoMantenimiento } from '../../models/atencion.model';
import { AtencionService } from '../../services/atencion.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-atencion-list',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    MatIconModule,
    MatSnackBarModule,
    RouterLink
  ],
  templateUrl: './atencion-list.component.html',
  styleUrl: './atencion-list.component.scss'
})
export class AtencionListComponent {
  readonly atencionService = inject(AtencionService);
  readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  // Reloj reactivo en tiempo real (se actualiza cada 30s para refrescar SLA en vivo)
  readonly relojActual = signal<number>(Date.now());

  constructor() {
    this.route.queryParamMap.subscribe(params => {
      const reporteIdParam = params.get('reporte');
      if (reporteIdParam) {
        this.searchQuery.set(reporteIdParam.trim());
      }
    });

    if (typeof window !== 'undefined') {
      const timerId = window.setInterval(() => {
        this.relojActual.set(Date.now());
      }, 30000);
      this.destroyRef.onDestroy(() => window.clearInterval(timerId));
    }
  }

  // Estado reactivo de filtros con Signals
  readonly searchQuery = signal<string>('');
  readonly selectedEstado = signal<string>('');
  readonly selectedTecnico = signal<string>('');
  readonly selectedPrioridad = signal<'' | 'ALTA' | 'MEDIA' | 'BAJA'>('');
  readonly soloAlertaSla = signal<boolean>(false);
  readonly ordenarPorUrgencia = signal<boolean>(false);
  readonly mostrarMenuTecnico = signal<boolean>(false);

  // Notificaciones y retroalimentación para el usuario
  readonly mensajeExito = signal<string | null>(null);
  readonly mensajeAlerta = signal<string | null>(null);

  // Modal de Resolución Técnica (Semana 13)
  readonly mostrarModalResolucion = signal<boolean>(false);
  readonly atencionSeleccionada = signal<Atencion | null>(null);
  readonly resolucionObservaciones = signal<string>('');
  readonly resolucionTipoSolucion = signal<string>('Reemplazo de componente');
  readonly resolucionRepuesto = signal<string>('');
  readonly resolucionEvidencia = signal<string | null>(null);
  readonly resolucionEvidenciaNombre = signal<string>('');
  readonly resolucionConfirmacion = signal<boolean>(false);
  readonly errorResolucion = signal<string | null>(null);

  // Modal de Nueva Orden de Atención Técnica (Semana 13)
  readonly mostrarModalNueva = signal<boolean>(false);
  readonly nuevoReporteId = signal<number | null>(null);
  readonly nuevoAulaCodigo = signal<string>('A-101');
  readonly nuevoTecnico = signal<string>('tecnico01');
  readonly nuevoTipoMantenimiento = signal<TipoMantenimiento>('CORRECTIVO');
  readonly nuevaPrioridad = signal<'ALTA' | 'MEDIA' | 'BAJA'>('MEDIA');
  readonly nuevasObservaciones = signal<string>('');
  readonly errorNueva = signal<string | null>(null);

  // Atenciones obtenidas reactivamente desde el servicio (Semana 14)
  readonly atenciones = this.atencionService.atenciones;
  readonly reportesPendientes = this.atencionService.reportesPendientes;
  readonly cargando = this.atencionService.cargando;

  // Usuario técnico en sesión actual (obtenido dinámicamente desde AuthService / JWT)
  readonly tecnicoLogueado = computed(() => {
    const sesion = this.authService.sesion();
    if (!sesion) return 'tecnico01';
    return sesion.nombreCompleto || sesion.username;
  });

  esMiAtencion(atencion: Atencion): boolean {
    const encargado = (atencion.tecnicoEncargado || '').trim().toLowerCase();
    const sesion = this.authService.sesion();
    if (!encargado) return false;
    if (!sesion) return encargado === 'tecnico01';
    return (
      encargado === (sesion.nombreCompleto || '').trim().toLowerCase() ||
      encargado === (sesion.username || '').trim().toLowerCase()
    );
  }

  private resolverSolicitadoPor(atencion: Atencion): string {
    const sesion = this.authService.sesion();
    const encargado = (atencion.tecnicoEncargado || '').trim().toLowerCase();
    if (sesion && encargado === (sesion.username || '').trim().toLowerCase()) {
      return sesion.username;
    }
    return this.tecnicoLogueado();
  }

  // Opciones de técnicos para el modal de Derivar / Nueva Atención (combina BD + técnicos base)
  readonly opcionesTecnicosModal = computed(() => {
    const registrados = this.authService.tecnicosRegistrados();
    const mapa = new Map<string, string>();

    for (const t of registrados) {
      const clave = t.nombreCompleto || t.username;
      const etiqueta = `${t.nombreCompleto} (@${t.username} • ${t.especialidad || 'Soporte Técnico'})`;
      mapa.set(clave, etiqueta);
    }

    for (const a of this.atenciones()) {
      if (a.tecnicoEncargado && !mapa.has(a.tecnicoEncargado)) {
        mapa.set(a.tecnicoEncargado, `${a.tecnicoEncargado} (Especialista en Turno)`);
      }
    }

    return Array.from(mapa.entries()).map(([valor, etiqueta]) => ({ valor, etiqueta }));
  });

  // Permisos según rol RBAC (ROLE_TECNICO o ROLE_ADMIN)
  readonly puedeGestionar = computed(() => {
    return this.authService.puedeActualizarReportes();
  });

  // Lista filtrada reactiva en tiempo real (por texto, estado, técnico, prioridad y alerta SLA)
  readonly filteredAtenciones = computed(() => {
    const query = this.searchQuery().trim().toUpperCase();
    const estado = this.selectedEstado();
    const tecnico = this.selectedTecnico();
    const prioridad = this.selectedPrioridad();
    const soloAlerta = this.soloAlertaSla();
    const porUrgencia = this.ordenarPorUrgencia();

    const filtradas = this.atenciones().filter(item => {
      const matchesQuery =
        !query ||
        item.tecnicoEncargado.toUpperCase().includes(query) ||
        (item.aulaCodigo && item.aulaCodigo.toUpperCase().includes(query)) ||
        (item.observaciones && item.observaciones.toUpperCase().includes(query)) ||
        String(item.id).includes(query) ||
        String(item.reporteId).includes(query);

      const matchesEstado = !estado || item.estado === estado;
      const matchesTecnico = !tecnico || item.tecnicoEncargado === tecnico;
      const matchesPrioridad = !prioridad || item.prioridad === prioridad;
      const matchesSla = !soloAlerta || this.calcularSLA(item).nivel === 'alerta';

      return matchesQuery && matchesEstado && matchesTecnico && matchesPrioridad && matchesSla;
    });

    if (!porUrgencia) {
      return filtradas;
    }

    const pesoPrioridad = (p?: string): number => (p === 'ALTA' ? 0 : p === 'MEDIA' ? 1 : 2);
    return [...filtradas].sort((a, b) => pesoPrioridad(a.prioridad) - pesoPrioridad(b.prioridad));
  });

  // Métricas reactivas y KPIs operacionales
  readonly totalAtenciones = computed(() => this.atenciones().length);
  readonly totalPendientes = computed(() => this.atenciones().filter(a => a.estado === 'PENDIENTE').length);
  readonly totalEnAtencion = computed(() => this.atenciones().filter(a => a.estado === 'EN_ATENCION').length);
  readonly totalResueltos = computed(() => this.atenciones().filter(a => a.estado === 'RESUELTO').length);
  readonly totalAlertaSla = computed(() =>
    this.atenciones().filter(a => this.calcularSLA(a).nivel === 'alerta').length
  );

  // KPI Gerencial: Tasa de Resolución porcentual
  readonly tasaResolucion = computed(() => {
    const total = this.totalAtenciones();
    if (total === 0) return 0;
    return Math.round((this.totalResueltos() / total) * 100);
  });

  // Lista de técnicos disponibles con carga activa (incluye técnicos registrados en BD)
  readonly tecnicosDisponibles = computed(() => {
    const map = new Map<string, number>();
    for (const t of this.authService.tecnicosRegistrados()) {
      const nombre = t.nombreCompleto || t.username;
      if (!map.has(nombre)) {
        map.set(nombre, 0);
      }
    }
    for (const atencion of this.atenciones()) {
      const count = map.get(atencion.tecnicoEncargado) || 0;
      map.set(atencion.tecnicoEncargado, count + 1);
    }
    return Array.from(map.entries()).map(([tecnico, count]) => ({ tecnico, count }));
  });

  formatCount(count: number): string {
    return String(count).padStart(2, '0');
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
  }

  filterByEstado(estado: string): void {
    this.selectedEstado.update(current => (current === estado ? '' : estado));
  }

  filterByTecnico(tecnico: string): void {
    this.selectedTecnico.set(tecnico);
    this.mostrarMenuTecnico.set(false);
  }

  toggleMenuTecnico(): void {
    this.mostrarMenuTecnico.update(v => !v);
  }

  cerrarMenuTecnico(): void {
    this.mostrarMenuTecnico.set(false);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.selectedEstado.set('');
    this.selectedTecnico.set('');
    this.selectedPrioridad.set('');
    this.soloAlertaSla.set(false);
    this.ordenarPorUrgencia.set(false);
    this.mostrarMenuTecnico.set(false);
  }

  filterByPrioridad(prioridad: '' | 'ALTA' | 'MEDIA' | 'BAJA'): void {
    this.selectedPrioridad.update(current => (current === prioridad ? '' : prioridad));
  }

  toggleSoloAlertaSla(): void {
    this.soloAlertaSla.update(v => !v);
  }

  toggleOrdenarPorUrgencia(): void {
    this.ordenarPorUrgencia.update(v => !v);
  }

  /**
   * Exporta las órdenes visibles (según filtros activos) en formato CSV con BOM UTF-8 compatible con Excel.
   */
  exportarAtencionesCsv(): void {
    const lista = this.filteredAtenciones();
    if (lista.length === 0 || typeof document === 'undefined') {
      return;
    }

    const cabeceras = [
      'Orden',
      'Reporte Origen',
      'Aula',
      'Tipo Mantenimiento',
      'Urgencia',
      'Estado',
      'Especialista',
      'Fecha Apertura',
      'Fecha Cierre',
      'Indicador SLA',
      'Estado SLA',
      'Observaciones'
    ];

    const escapar = (val: string | number | undefined) => {
      const texto = String(val ?? '').replace(/"/g, '""');
      return `"${texto}"`;
    };

    const filas = lista.map(a => {
      const sla = this.calcularSLA(a);
      return [
        `#${this.formatCount(a.id)}`,
        `#${this.formatCount(a.reporteId)}`,
        a.aulaCodigo || 'N/A',
        this.getMantenimientoLabel(a.tipoMantenimiento),
        this.getNivelUrgencia(a).label,
        this.getEstadoLabel(a.estado),
        a.tecnicoEncargado,
        a.fechaRegistro,
        a.fechaResolucion || 'En curso',
        sla.texto,
        sla.badge,
        a.observaciones || ''
      ]
        .map(escapar)
        .join(';');
    });

    const contenidoCsv = '\uFEFF' + [cabeceras.join(';'), ...filas].join('\r\n');
    const blob = new Blob([contenidoCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `atenciones-classcare-utp-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);

    this.mostrarExito(`Se exportaron ${lista.length} órdenes técnicas a CSV.`);
  }

  // --- Acciones de Cambio de Estado (Semana 13 y 14) ---

  iniciarAtencion(atencion: Atencion): void {
    if (!this.puedeGestionar()) {
      this.mostrarAlerta('Acceso denegado: debes autenticarte como personal técnico o administrador en la barra superior.');
      return;
    }

    const usuario = this.resolverSolicitadoPor(atencion);
    this.atencionService.iniciarAtencion(atencion.id, usuario).subscribe({
      next: () => {
        this.relojActual.set(Date.now());
        this.mostrarExito(`Orden #${atencion.id} iniciada con éxito. El caso pasó a estado EN ATENCIÓN.`);
      },
      error: (err) => {
        this.mostrarAlerta(`Error al iniciar atención: ${err.message || 'Verifica los permisos en el servidor.'}`);
      }
    });
  }

  abrirModalResolucion(atencion: Atencion): void {
    if (!this.puedeGestionar()) {
      this.mostrarAlerta('Acceso denegado: solo el personal técnico autorizado puede registrar resoluciones.');
      return;
    }

    this.atencionSeleccionada.set(atencion);
    this.resolucionObservaciones.set('');
    this.resolucionTipoSolucion.set('Reemplazo de componente');
    this.resolucionRepuesto.set('');
    this.resolucionEvidencia.set(null);
    this.resolucionEvidenciaNombre.set('');
    this.resolucionConfirmacion.set(false);
    this.errorResolucion.set(null);
    this.mostrarModalResolucion.set(true);
  }

  cerrarModalResolucion(): void {
    this.mostrarModalResolucion.set(false);
    this.atencionSeleccionada.set(null);
    this.resolucionEvidencia.set(null);
    this.resolucionEvidenciaNombre.set('');
    this.errorResolucion.set(null);
  }

  onSeleccionarFotoResolucion(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const archivo = input?.files?.[0];
    if (!archivo) {
      return;
    }
    if (!archivo.type.startsWith('image/')) {
      this.errorResolucion.set('Solo se permiten archivos de imagen (JPG, PNG o WebP).');
      return;
    }
    if (archivo.size > 5 * 1024 * 1024) {
      this.errorResolucion.set('La imagen supera el límite de 5 MB.');
      return;
    }

    this.errorResolucion.set(null);
    const reader = new FileReader();
    reader.onload = () => {
      const base64Original = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxAncho = 900;
        const escala = img.width > maxAncho ? maxAncho / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          this.resolucionEvidencia.set(base64Original);
          this.resolucionEvidenciaNombre.set(archivo.name);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        this.resolucionEvidencia.set(canvas.toDataURL('image/jpeg', 0.78));
        this.resolucionEvidenciaNombre.set(archivo.name);
      };
      img.src = base64Original;
    };
    reader.readAsDataURL(archivo);
  }

  quitarFotoResolucion(inputRef?: HTMLInputElement): void {
    this.resolucionEvidencia.set(null);
    this.resolucionEvidenciaNombre.set('');
    if (inputRef) {
      inputRef.value = '';
    }
  }

  guardarResolucion(): void {
    const atencion = this.atencionSeleccionada();
    if (!atencion) return;

    const obs = this.resolucionObservaciones().trim();
    if (!obs || obs.length < 10) {
      this.errorResolucion.set('El diagnóstico técnico es obligatorio y debe tener al menos 10 caracteres.');
      return;
    }
    if (obs.length > 500) {
      this.errorResolucion.set('El diagnóstico técnico no puede superar los 500 caracteres.');
      return;
    }

    if (!this.resolucionConfirmacion()) {
      this.errorResolucion.set('Debes marcar la casilla certificando la operatividad del aula.');
      return;
    }

    const detalle = `${this.resolucionTipoSolucion()}${this.resolucionRepuesto() ? ' - Repuesto: ' + this.resolucionRepuesto().trim() : ''}`;
    const usuario = this.resolverSolicitadoPor(atencion);
    const evidencia = this.resolucionEvidencia() || undefined;

    this.atencionService.resolverAtencion(atencion.id, obs, detalle, usuario, evidencia).subscribe({
      next: () => {
        this.relojActual.set(Date.now());
        this.cerrarModalResolucion();
        this.mostrarExito(`Orden #${atencion.id} resuelta y certificada correctamente. ¡Aula 100% operativa!`);
      },
      error: (err) => {
        this.errorResolucion.set(`No se pudo resolver la atención: ${err.message || 'Error en el servidor.'}`);
      }
    });
  }

  // --- Acciones de Triaje Rápido (Bandeja de Entrada de Reportes) ---

  tomarReporte(rep: ReportePendienteAsignacion): void {
    if (!this.puedeGestionar()) {
      this.mostrarAlerta('Acceso denegado: debes tener rol Técnico o Admin para asignarte reportes.');
      return;
    }

    const usuario = this.tecnicoLogueado();
    this.atencionService.autoAsignarReporte(rep, usuario).subscribe({
      next: (nueva) => {
        this.mostrarExito(`Orden #${nueva.id} generada y asignada a ${usuario} para el Aula ${nueva.aulaCodigo}.`);
      },
      error: (err) => {
        this.mostrarAlerta(`Error al asignar reporte: ${err.message || 'Verifica el servidor.'}`);
      }
    });
  }

  abrirModalAsignarReporte(rep: ReportePendienteAsignacion): void {
    if (!this.puedeGestionar()) {
      this.mostrarAlerta('Acceso denegado: solo personal técnico o administradores pueden asignar reportes.');
      return;
    }

    this.nuevoReporteId.set(rep.id);
    this.nuevoAulaCodigo.set(rep.aulaId);
    this.nuevoTecnico.set(this.tecnicoLogueado());
    this.nuevoTipoMantenimiento.set('CORRECTIVO');
    const p = (['ALTA', 'MEDIA', 'BAJA'].includes(rep.prioridad) ? rep.prioridad : 'MEDIA') as 'ALTA' | 'MEDIA' | 'BAJA';
    this.nuevaPrioridad.set(p);
    this.nuevasObservaciones.set(rep.descripcion);
    this.errorNueva.set(null);
    this.mostrarModalNueva.set(true);
  }

  abrirModalNueva(): void {
    if (!this.puedeGestionar()) {
      this.mostrarAlerta('Acceso denegado: solo personal técnico o administradores pueden crear órdenes de atención.');
      return;
    }

    this.nuevoReporteId.set(null);
    this.nuevoAulaCodigo.set('A-101');
    this.nuevoTecnico.set(this.tecnicoLogueado());
    this.nuevoTipoMantenimiento.set('CORRECTIVO');
    this.nuevaPrioridad.set('MEDIA');
    this.nuevasObservaciones.set('');
    this.errorNueva.set(null);
    this.mostrarModalNueva.set(true);
  }

  cerrarModalNueva(): void {
    this.mostrarModalNueva.set(false);
    this.errorNueva.set(null);
  }

  crearNuevaAtencion(): void {
    const repId = this.nuevoReporteId();
    if (!repId || repId <= 0) {
      this.errorNueva.set('Debes ingresar un número válido de Reporte / Ticket de origen.');
      return;
    }

    const tecnico = this.nuevoTecnico().trim();
    if (!tecnico) {
      this.errorNueva.set('Debes asignar un técnico responsable para el caso.');
      return;
    }
    if (tecnico.length > 100) {
      this.errorNueva.set('El nombre del técnico no puede superar los 100 caracteres.');
      return;
    }
    const obsNueva = this.nuevasObservaciones().trim();
    if (obsNueva.length > 1000) {
      this.errorNueva.set('Las observaciones no pueden superar los 1000 caracteres.');
      return;
    }

    this.atencionService.crearAtencion({
      reporteId: repId,
      tecnicoEncargado: tecnico,
      aulaCodigo: this.nuevoAulaCodigo(),
      prioridad: this.nuevaPrioridad(),
      tipoMantenimiento: this.nuevoTipoMantenimiento(),
      observaciones: this.nuevasObservaciones().trim() || 'Orden técnica creada manualmente.',
      impactoAcademico: 'Atención prioritaria asignada en campus'
    }).subscribe({
      next: (nueva) => {
        this.cerrarModalNueva();
        this.mostrarExito(`Nueva Orden #${nueva.id} para Aula ${nueva.aulaCodigo} generada con éxito.`);
      },
      error: (err) => {
        this.errorNueva.set(`No se pudo generar la orden: ${err.message || 'Error de validación.'}`);
      }
    });
  }

  cerrarMensaje(): void {
    this.mensajeExito.set(null);
    this.mensajeAlerta.set(null);
  }

  private mostrarExito(mensaje: string): void {
    this.snackBar.open(mensaje, 'Cerrar', {
      duration: 4000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom'
    });
  }

  private mostrarAlerta(mensaje: string): void {
    this.snackBar
      .open(mensaje, 'Iniciar sesión', {
        duration: 5000,
        horizontalPosition: 'end',
        verticalPosition: 'bottom'
      })
      .onAction()
      .subscribe(() => {
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/atenciones' } });
      });
  }

  // Stepper de Ciclo de Vida: 1=Asignado, 2=En Proceso, 3=Certificado
  getPasoActivo(estado: EstadoAtencion): number {
    switch (estado) {
      case 'PENDIENTE': return 1;
      case 'EN_ATENCION': return 2;
      case 'RESUELTO': return 3;
    }
  }

  getEstadoLabel(estado: EstadoAtencion): string {
    switch (estado) {
      case 'PENDIENTE': return 'PENDIENTE';
      case 'EN_ATENCION': return 'EN ATENCIÓN';
      case 'RESUELTO': return 'RESUELTO';
    }
  }

  getEstadoIcon(estado: EstadoAtencion): string {
    switch (estado) {
      case 'PENDIENTE': return 'schedule';
      case 'EN_ATENCION': return 'engineering';
      case 'RESUELTO': return 'check_circle';
    }
  }

  getMantenimientoLabel(tipo?: TipoMantenimiento): string {
    return tipo === 'PREVENTIVO' ? 'Mant. Preventivo' : 'Mant. Correctivo';
  }

  // --- Modal de Ficha Técnica / Acta de Conformidad (Opción 2) ---
  readonly mostrarModalFicha = signal<boolean>(false);
  readonly atencionFicha = signal<Atencion | null>(null);

  abrirModalFicha(atencion: Atencion): void {
    this.atencionFicha.set(atencion);
    this.mostrarModalFicha.set(true);
  }

  cerrarModalFicha(): void {
    this.mostrarModalFicha.set(false);
    this.atencionFicha.set(null);
  }

  imprimirFicha(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  copiarResumenFicha(atencion: Atencion): void {
    const sla = this.calcularSLA(atencion);
    const resumen = [
      `ACTA: ${this.generarCodigoActa(atencion)}`,
      `Aula: ${atencion.aulaCodigo || 'N/A'} | Reporte #${this.formatCount(atencion.reporteId)}`,
      `Especialista: ${atencion.tecnicoEncargado} | Estado: ${this.getEstadoLabel(atencion.estado)}`,
      `Urgencia: ${this.getNivelUrgencia(atencion).label} | SLA: ${sla.texto} (${sla.badge})`,
      `Dictamen: ${atencion.observaciones || 'Sin observaciones registradas.'}`
    ].join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(resumen).then(() => {
        this.mostrarExito(`Resumen de ${this.generarCodigoActa(atencion)} copiado al portapapeles.`);
      });
    }
  }

  // --- Indicador de Tiempo de Atención (SLA) y Nivel de Urgencia (Opción 3) ---
  getNivelUrgencia(atencion: Atencion): { label: string; icono: string; clase: string } {
    const prio = atencion.prioridad;
    if (prio === 'ALTA') {
      return { label: 'CRÍTICA / ALTA', icono: 'priority_high', clase: 'urgencia-alta' };
    }
    if (prio === 'BAJA') {
      return { label: 'PREVENTIVO / BAJA', icono: 'check_circle', clase: 'urgencia-baja' };
    }
    return { label: 'PRIORIDAD MEDIA', icono: 'warning_amber', clase: 'urgencia-media' };
  }

  private formatearDuracion(minutos: number): string {
    if (minutos <= 0) return '<1m';
    if (minutos < 60) return `${minutos}m`;
    const dias = Math.floor(minutos / 1440);
    const horas = Math.floor((minutos % 1440) / 60);
    const mins = minutos % 60;
    if (dias > 0) return horas > 0 ? `${dias}d ${horas}h` : `${dias}d`;
    return mins > 0 ? `${horas}h ${mins}m` : `${horas}h`;
  }

  calcularSLA(atencion: Atencion): { texto: string; badge: string; nivel: 'en_tiempo' | 'alerta' | 'resuelto' } {
    if (atencion.estado === 'RESUELTO') {
      const tiempo = this.calcularTiempoResolucion(atencion);
      return {
        texto: `Resuelto en ${tiempo}`,
        badge: 'SLA CUMPLIDO',
        nivel: 'resuelto'
      };
    }

    const ahora = this.relojActual();

    if (atencion.estado === 'EN_ATENCION') {
      const inicioMs = new Date(atencion.fechaInicioAtencion || atencion.fechaRegistro).getTime();
      const difMin = Math.max(0, Math.floor((ahora - inicioMs) / 60000));
      const texto = `En sitio: ${this.formatearDuracion(difMin)}`;
      if (difMin <= 180) {
        return { texto, badge: 'EN CURSO', nivel: 'en_tiempo' };
      }
      const dias = Math.floor(difMin / 1440);
      const badge = dias > 0 ? `SLA +${dias}d` : 'SLA >3h';
      return { texto, badge, nivel: 'alerta' };
    }

    // PENDIENTE
    const reg = new Date(atencion.fechaRegistro).getTime();
    const difMin = Math.max(0, Math.floor((ahora - reg) / 60000));
    if (difMin <= 45) {
      return { texto: `Espera: ${this.formatearDuracion(difMin)}`, badge: 'EN PLAZO', nivel: 'en_tiempo' };
    }
    if (difMin <= 480) {
      return { texto: `Espera: ${this.formatearDuracion(difMin)}`, badge: '¡ATENDER!', nivel: 'alerta' };
    }
    const dias = Math.floor(difMin / 1440);
    const badge = dias > 0 ? `CRÍTICO • ${dias}d` : 'CRÍTICO';
    return { texto: `Espera: ${this.formatearDuracion(difMin)}`, badge, nivel: 'alerta' };
  }

  calcularTiempoResolucion(atencion: Atencion): string {
    if (!atencion.fechaResolucion) {
      return '45m';
    }
    const baseMs = new Date(atencion.fechaInicioAtencion || atencion.fechaRegistro).getTime();
    const resMs = new Date(atencion.fechaResolucion).getTime();
    const difMin = Math.max(1, Math.round((resMs - baseMs) / 60000));
    return this.formatearDuracion(difMin);
  }

  generarCodigoActa(atencion: Atencion): string {
    return `ACTA-UTP-${new Date().getFullYear()}-${String(atencion.id).padStart(4, '0')}`;
  }
}
