export type TipoProblema = 'TECNOLOGICO' | 'ELECTRICO' | 'MOBILIARIO' | 'INFRAESTRUCTURA' | 'OTRO';
export type Prioridad = 'ALTA' | 'MEDIA' | 'BAJA';
export type EstadoReporte = 'PENDIENTE' | 'EN_ATENCION' | 'RESUELTO';

export interface AulaDisponible {
  id?: number;
  codigo: string;
  ubicacion: string;
  capacidad?: number;
  estado?: string;
}

export interface Reporte {
  id: number;
  aulaId: string;
  aulaInternoId?: number;
  aulaUbicacion?: string;
  tipoProblema: TipoProblema;
  prioridad: Prioridad;
  estado: EstadoReporte;
  descripcion: string;
  fechaRegistro: string;
  reportadoPor?: string;
  evidenciaImagen?: string | null;
}

export interface CrearReportePayload {
  aulaId: string;
  aulaUbicacion: string;
  tipoProblema: TipoProblema;
  prioridad: Prioridad;
  descripcion: string;
  evidenciaImagen?: string | null;
}

export interface CrearReporteRequestDTO {
  aulaId: string;
  tipoProblema: TipoProblema;
  descripcion: string;
  prioridad: Prioridad;
  reportadoPor?: string;
  evidenciaImagen?: string | null;
}

export interface ActualizarReporteRequestDTO {
  descripcion: string;
  tipoProblema: TipoProblema;
  prioridad: Prioridad;
  estado: EstadoReporte;
  evidenciaImagen?: string | null;
}
