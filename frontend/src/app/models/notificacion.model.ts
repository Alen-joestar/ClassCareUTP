export type TipoNotificacion =
  | 'NUEVO_REPORTE'
  | 'ATENCION_INICIADA'
  | 'INCIDENCIA_RESUELTA';

export interface Notificacion {
  id: number;
  tipo: TipoNotificacion;
  reporteId: number;
  aulaCodigo: string;
  titulo: string;
  mensaje: string;
  fechaRegistro: string;
  leida: boolean;
}

export interface SuscripcionAula {
  aulaId: number;
  codigo: string;
  ubicacion: string;
}
