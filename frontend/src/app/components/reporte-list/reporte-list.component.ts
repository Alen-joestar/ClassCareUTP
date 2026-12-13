import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EstadoReporte, Prioridad, TipoProblema } from '../../models/reporte.model';
import { AuthService } from '../../services/auth.service';
import { ReporteService } from '../../services/reporte.service';

export type OrdenReportes = 'RECIENTES' | 'PRIORIDAD_ALTA' | 'PENDIENTES_PRIMERO';

@Component({
  selector: 'app-reporte-list',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatIconModule
  ],
  templateUrl: './reporte-list.component.html',
  styleUrl: './reporte-list.component.scss'
})
export class ReporteListComponent {
  private readonly reporteService = inject(ReporteService);
  protected readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    this.route.queryParamMap.subscribe(params => {
      const aulaQuery = params.get('aula');
      if (aulaQuery) {
        this.searchQuery.set(aulaQuery.trim());
        this.paginaActual.set(1);
      }
    });
  }

  // Estado reactivo de filtros, archivo de resueltos, paginación y ordenamiento con Signals
  readonly searchQuery = signal<string>('');
  readonly selectedPrioridad = signal<string>('');
  readonly selectedCategoria = signal<string>('');
  readonly selectedEstado = signal<string>('');
  readonly sortBy = signal<OrdenReportes>('RECIENTES');
  readonly soloMisReportes = signal<boolean>(false);
  // Por defecto oculta los resueltos del tablero activo diario para que no se acumulen eternamente
  readonly ocultarResueltos = signal<boolean>(true);
  readonly mostrarMenuFiltros = signal<boolean>(false);
  readonly modoVista = signal<'cards' | 'table'>('cards');
  readonly paginaActual = signal<number>(1);

  readonly vistaEfectiva = computed<'cards' | 'table'>(() =>
    this.authService.puedeActualizarReportes() ? this.modoVista() : 'cards'
  );

  readonly itemsPorPagina = computed(() => (this.vistaEfectiva() === 'table' ? 8 : 6));

  // Cantidad de filtros/ordenamientos activos dentro del menú desplegable
  readonly totalFiltrosActivos = computed(() => {
    let count = 0;
    if (this.selectedCategoria()) count++;
    if (this.selectedPrioridad()) count++;
    if (this.sortBy() !== 'RECIENTES') count++;
    if (this.soloMisReportes()) count++;
    if (!this.ocultarResueltos() && this.selectedEstado() === '') count++;
    return count;
  });

  readonly hayFiltrosActivos = computed(() =>
    Boolean(
      this.searchQuery().trim() ||
        this.selectedCategoria() ||
        this.selectedPrioridad() ||
        this.selectedEstado() ||
        this.soloMisReportes() ||
        this.sortBy() !== 'RECIENTES'
    )
  );

  // Fuente de datos compartida desde ReporteService
  readonly reportes = this.reporteService.reportes;
  readonly cargando = this.reporteService.cargando;
  readonly backendConectado = this.reporteService.backendConectado;

  reintentarCarga(): void {
    this.reporteService.cargarReportes();
  }

  // Lista filtrada y ordenada reactiva calculada automáticamente
  readonly filteredReportes = computed(() => {
    const query = this.searchQuery().trim().toUpperCase();
    const prioridad = this.selectedPrioridad();
    const categoria = this.selectedCategoria();
    const estado = this.selectedEstado();
    const orden = this.sortBy();
    const misReportes = this.soloMisReportes();
    const excluirResueltos = this.ocultarResueltos() && estado === '';
    const sesion = this.authService.sesion();
    const miNombre = (sesion?.nombreCompleto || '').trim().toUpperCase();
    const miUsername = (sesion?.username || '').trim().toUpperCase();

    const filtrados = this.reportes().filter(reporte => {
      if (excluirResueltos && reporte.estado === 'RESUELTO') {
        return false;
      }
      const autorReporte = (reporte.reportadoPor || 'Comunidad Académica UTP').trim().toUpperCase();
      const matchesQuery =
        !query ||
        reporte.aulaId.toUpperCase().includes(query) ||
        reporte.descripcion.toUpperCase().includes(query) ||
        (reporte.aulaUbicacion ?? '').toUpperCase().includes(query) ||
        autorReporte.includes(query);
      const matchesPrioridad = !prioridad || reporte.prioridad === prioridad;
      const matchesCategoria = !categoria || reporte.tipoProblema === categoria;
      const matchesEstado = !estado || reporte.estado === estado;
      const matchesAutor =
        !misReportes ||
        (Boolean(miNombre) && autorReporte.includes(miNombre)) ||
        (Boolean(miUsername) && autorReporte.includes(miUsername));
      return matchesQuery && matchesPrioridad && matchesCategoria && matchesEstado && matchesAutor;
    });

    const pesoPrioridad: Record<Prioridad, number> = { ALTA: 3, MEDIA: 2, BAJA: 1 };
    const pesoEstado: Record<EstadoReporte, number> = { PENDIENTE: 1, EN_ATENCION: 2, RESUELTO: 3 };

    return [...filtrados].sort((a, b) => {
      if (orden === 'PRIORIDAD_ALTA') {
        const diffPrio = pesoPrioridad[b.prioridad] - pesoPrioridad[a.prioridad];
        if (diffPrio !== 0) {
          return diffPrio;
        }
      }
      if (orden === 'PENDIENTES_PRIMERO') {
        const diffEstado = pesoEstado[a.estado] - pesoEstado[b.estado];
        if (diffEstado !== 0) {
          return diffEstado;
        }
      }
      return new Date(b.fechaRegistro).getTime() - new Date(a.fechaRegistro).getTime();
    });
  });

  // Paginación reactiva para soportar 100+ reportes sin acumulación infinita
  readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.filteredReportes().length / this.itemsPorPagina()))
  );

  readonly paginaActualVisible = computed(() =>
    Math.min(this.paginaActual(), this.totalPaginas())
  );

  readonly paginasVisibles = computed(() => {
    const total = this.totalPaginas();
    const cantidad = Math.min(total, 5);
    const inicio = Math.max(
      1,
      Math.min(this.paginaActualVisible() - 2, total - cantidad + 1)
    );
    return Array.from({ length: cantidad }, (_, idx) => inicio + idx);
  });

  readonly paginatedReportes = computed(() => {
    const size = this.itemsPorPagina();
    const start = (this.paginaActualVisible() - 1) * size;
    return this.filteredReportes().slice(start, start + size);
  });

  readonly primerResultado = computed(() =>
    this.filteredReportes().length === 0
      ? 0
      : (this.paginaActualVisible() - 1) * this.itemsPorPagina() + 1
  );

  readonly ultimoResultado = computed(() =>
    Math.min(
      this.paginaActualVisible() * this.itemsPorPagina(),
      this.filteredReportes().length
    )
  );

  // Métricas reactivas para el Hero Banner Marino Institucional
  readonly totalIncidencias = computed(() => this.reportes().length);
  readonly totalPendientes = computed(() => this.reportes().filter(r => r.estado === 'PENDIENTE').length);
  readonly totalEnAtencion = computed(() => this.reportes().filter(r => r.estado === 'EN_ATENCION').length);
  readonly totalResueltos = computed(() => this.reportes().filter(r => r.estado === 'RESUELTO').length);

  // Mejora 3: Tasa de Resolución (%) y Distribución Analítica por Categoría (Exclusivo Técnico/Admin)
  readonly tasaResolucion = computed(() => {
    const total = this.totalIncidencias();
    if (total === 0) return 0;
    return Math.round((this.totalResueltos() / total) * 100);
  });

  readonly resumenCategorias = computed(() => {
    const lista = this.reportes();
    const total = lista.length || 1;
    const tipos: TipoProblema[] = ['TECNOLOGICO', 'ELECTRICO', 'MOBILIARIO', 'INFRAESTRUCTURA', 'OTRO'];
    return tipos.map(tipo => {
      const cantidad = lista.filter(r => r.tipoProblema === tipo).length;
      return {
        tipo,
        label: this.getCategoriaLabel(tipo),
        icono: this.getCategoriaIcon(tipo),
        cantidad,
        porcentaje: lista.length === 0 ? 0 : Math.round((cantidad / total) * 100)
      };
    });
  });

  cambiarModoVista(modo: 'cards' | 'table'): void {
    this.modoVista.set(modo);
    this.paginaActual.set(1);
  }

  toggleCategoriaRapida(tipo: TipoProblema): void {
    this.selectedCategoria.update(actual => (actual === tipo ? '' : tipo));
    this.paginaActual.set(1);
  }

  irPagina(pagina: number): void {
    this.paginaActual.set(Math.max(1, Math.min(pagina, this.totalPaginas())));
  }

  // Mejora 5: Cálculo de Nivel de Urgencia SLA
  getSlaEtiqueta(prioridad: Prioridad, estado: EstadoReporte): string {
    if (estado === 'RESUELTO') {
      return 'SLA Cumplido • Cerrado';
    }
    if (estado === 'EN_ATENCION') {
      return prioridad === 'ALTA' ? 'SLA Crítico • En Sitio' : 'Intervención Activa';
    }
    if (prioridad === 'ALTA') {
      return 'SLA Crítico • Despacho Inmediato';
    }
    if (prioridad === 'MEDIA') {
      return 'SLA Estándar • En Cola (< 4h)';
    }
    return 'SLA Programado (< 24h)';
  }

  getSlaNivel(prioridad: Prioridad, estado: EstadoReporte): 'critico' | 'activo' | 'cumplido' | 'normal' {
    if (estado === 'RESUELTO') return 'cumplido';
    if (prioridad === 'ALTA') return 'critico';
    if (estado === 'EN_ATENCION') return 'activo';
    return 'normal';
  }

  formatCount(count: number): string {
    return String(count).padStart(2, '0');
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.paginaActual.set(1);
  }

  onPrioridadChange(value: string): void {
    this.selectedPrioridad.set(value);
    this.paginaActual.set(1);
  }

  onCategoriaChange(value: string): void {
    this.selectedCategoria.set(value);
    this.paginaActual.set(1);
  }

  onSortChange(value: OrdenReportes): void {
    this.sortBy.set(value);
    this.paginaActual.set(1);
  }

  onAutoriaChange(soloMios: boolean): void {
    this.soloMisReportes.set(soloMios);
    this.paginaActual.set(1);
  }

  onOcultarResueltosChange(ocultar: boolean): void {
    this.ocultarResueltos.set(ocultar);
    if (ocultar && this.selectedEstado() === 'RESUELTO') {
      this.selectedEstado.set('');
    }
    this.paginaActual.set(1);
  }

  mostrarHistorialResueltos(): void {
    this.ocultarResueltos.set(false);
    this.selectedEstado.set('RESUELTO');
    this.paginaActual.set(1);
  }

  mostrarSoloActivos(): void {
    this.ocultarResueltos.set(true);
    this.selectedEstado.set('');
    this.paginaActual.set(1);
  }

  filterByEstado(estado: string): void {
    if (estado === 'RESUELTO') {
      this.ocultarResueltos.set(false);
      this.selectedEstado.set('RESUELTO');
    } else if (estado === '') {
      // Al pulsar "Total Reportes" en el Hero Banner, muestra todos incluyendo resueltos
      this.ocultarResueltos.set(false);
      this.selectedEstado.set('');
    } else {
      this.selectedEstado.set(estado);
    }
    this.paginaActual.set(1);
  }

  toggleMenuFiltros(): void {
    this.mostrarMenuFiltros.update(v => !v);
  }

  cerrarMenuFiltros(): void {
    this.mostrarMenuFiltros.set(false);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.selectedPrioridad.set('');
    this.selectedCategoria.set('');
    this.selectedEstado.set('');
    this.sortBy.set('RECIENTES');
    this.soloMisReportes.set(false);
    this.ocultarResueltos.set(true);
    this.paginaActual.set(1);
    this.mostrarMenuFiltros.set(false);
    this.reporteService.cargarReportes();
    this.reporteService.cargarAulasSugeridas();
  }

  exportarReportesCsv(): void {
    const lista = this.filteredReportes();
    if (lista.length === 0 || typeof document === 'undefined') {
      return;
    }

    const cabeceras = [
      'ID',
      'Aula',
      'Ubicacion',
      'Categoria',
      'Prioridad',
      'Estado',
      'Reportado Por',
      'Fecha Registro',
      'Descripcion'
    ];

    const escapar = (val: string | number | undefined) => {
      const texto = String(val ?? '').replace(/"/g, '""');
      return `"${texto}"`;
    };

    const filas = lista.map(r =>
      [
        `#${this.formatCount(r.id)}`,
        r.aulaId,
        r.aulaUbicacion || 'Campus UTP',
        this.getCategoriaLabel(r.tipoProblema),
        this.getPrioridadLabel(r.prioridad),
        this.getEstadoLabel(r.estado),
        r.reportadoPor || 'Comunidad Académica UTP',
        r.fechaRegistro,
        r.descripcion
      ]
        .map(escapar)
        .join(';')
    );

    const contenidoCsv = '\uFEFF' + [cabeceras.join(';'), ...filas].join('\r\n');
    const blob = new Blob([contenidoCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `reportes-classcare-utp-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  sincronizarConBackend(): void {
    this.reporteService.cargarReportes();
    this.reporteService.cargarAulasSugeridas();
  }

  getPasoEstado(estado: EstadoReporte): number {
    switch (estado) {
      case 'PENDIENTE': return 1;
      case 'EN_ATENCION': return 2;
      case 'RESUELTO': return 3;
    }
  }

  getEstadoLabel(estado: EstadoReporte): string {
    switch (estado) {
      case 'PENDIENTE': return 'PENDIENTE';
      case 'EN_ATENCION': return 'EN ATENCIÓN';
      case 'RESUELTO': return 'RESUELTO';
    }
  }

  getPrioridadLabel(prioridad: Prioridad): string {
    switch (prioridad) {
      case 'ALTA': return 'Prioridad Alta';
      case 'MEDIA': return 'Prioridad Media';
      case 'BAJA': return 'Prioridad Baja';
    }
  }

  getImpactoAula(prioridad: Prioridad, estado: EstadoReporte): string {
    if (estado === 'RESUELTO') {
      return 'Aula 100% operativa';
    }
    if (prioridad === 'ALTA') {
      return 'Inhabilita uso en clase';
    }
    return 'Aula operativa con obs.';
  }

  getCategoriaLabel(tipo: TipoProblema): string {
    switch (tipo) {
      case 'TECNOLOGICO': return 'Tecnológico';
      case 'ELECTRICO': return 'Eléctrico';
      case 'MOBILIARIO': return 'Mobiliario';
      case 'INFRAESTRUCTURA': return 'Infraestructura';
      case 'OTRO': return 'Otro';
    }
  }

  getCategoriaIcon(tipo: TipoProblema): string {
    switch (tipo) {
      case 'TECNOLOGICO': return 'videocam_off';
      case 'ELECTRICO': return 'bolt';
      case 'MOBILIARIO': return 'chair';
      case 'INFRAESTRUCTURA': return 'ac_unit';
      case 'OTRO': return 'build';
    }
  }
}
