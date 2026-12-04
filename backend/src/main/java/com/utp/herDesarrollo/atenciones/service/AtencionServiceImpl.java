package com.utp.herDesarrollo.atenciones.service;

import com.utp.herDesarrollo.atenciones.dto.ActualizarEstadoAtencionDTO;
import com.utp.herDesarrollo.atenciones.dto.AtencionResponseDTO;
import com.utp.herDesarrollo.atenciones.dto.CrearAtencionDTO;
import com.utp.herDesarrollo.atenciones.exception.AtencionNoEncontradaException;
import com.utp.herDesarrollo.atenciones.exception.ReglaNegocioAtencionException;
import com.utp.herDesarrollo.atenciones.model.Atencion;
import com.utp.herDesarrollo.atenciones.model.EstadoAtencion;
import com.utp.herDesarrollo.atenciones.repository.AtencionRepository;
import com.utp.herDesarrollo.aulas.model.Aula;
import com.utp.herDesarrollo.aulas.repository.AulaRepository;
import com.utp.herDesarrollo.reportes.application.exception.RecursoNoEncontradoException;
import com.utp.herDesarrollo.reportes.domain.model.EstadoReporte;
import com.utp.herDesarrollo.reportes.domain.model.Reporte;
import com.utp.herDesarrollo.reportes.domain.repository.ReporteRepository;
import com.utp.herDesarrollo.notificaciones.model.TipoNotificacion;
import com.utp.herDesarrollo.notificaciones.service.NotificacionService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class AtencionServiceImpl implements AtencionService {

    private static final int TECNICO_MAX_LONGITUD = 100;
    private static final int OBSERVACIONES_MAX_LONGITUD = 1000;

    private final AtencionRepository atencionRepository;
    private final ReporteRepository reporteRepository;
    private final AulaRepository aulaRepository;
    private final NotificacionService notificacionService;

    public AtencionServiceImpl(AtencionRepository atencionRepository,
                               ReporteRepository reporteRepository) {
        this(atencionRepository, reporteRepository, null, null);
    }

    @Autowired
    public AtencionServiceImpl(AtencionRepository atencionRepository,
                               ReporteRepository reporteRepository,
                               AulaRepository aulaRepository,
                               NotificacionService notificacionService) {
        this.atencionRepository = atencionRepository;
        this.reporteRepository = reporteRepository;
        this.aulaRepository = aulaRepository;
        this.notificacionService = notificacionService;
    }

    @Override
    @Transactional
    public AtencionResponseDTO crearAtencion(CrearAtencionDTO dto) {
        if (dto == null) {
            throw new ReglaNegocioAtencionException("Los datos de la atención no pueden ser nulos");
        }
        if (dto.getReporteId() == null) {
            throw new ReglaNegocioAtencionException("El ID del reporte es obligatorio");
        }
        if (dto.getTecnicoEncargado() == null || dto.getTecnicoEncargado().isBlank()) {
            throw new ReglaNegocioAtencionException("El nombre del técnico encargado es obligatorio");
        }
        String tecnicoLimpio = dto.getTecnicoEncargado().trim();
        if (tecnicoLimpio.length() > TECNICO_MAX_LONGITUD) {
            throw new ReglaNegocioAtencionException(
                    "El nombre del técnico encargado no puede superar los " + TECNICO_MAX_LONGITUD + " caracteres");
        }
        String observacionesLimpias = dto.getObservaciones() != null ? dto.getObservaciones().trim() : null;
        if (observacionesLimpias != null && observacionesLimpias.length() > OBSERVACIONES_MAX_LONGITUD) {
            throw new ReglaNegocioAtencionException(
                    "Las observaciones no pueden superar los " + OBSERVACIONES_MAX_LONGITUD + " caracteres");
        }

        Reporte reporte = reporteRepository.findById(dto.getReporteId())
                .orElseThrow(() -> new RecursoNoEncontradoException(
                        "No existe un reporte con ID: " + dto.getReporteId()));

        if (reporte.getEstado() == EstadoReporte.RESUELTO) {
            throw new ReglaNegocioAtencionException(
                    "No se puede crear una atención para el reporte #" + dto.getReporteId()
                            + " porque ya se encuentra resuelto");
        }

        long atencionesActivas = atencionRepository.countByReporte_IdAndEstadoNot(
                dto.getReporteId(), EstadoAtencion.RESUELTO);
        if (atencionesActivas > 0) {
            throw new ReglaNegocioAtencionException(
                    "El reporte con ID " + dto.getReporteId() + " ya cuenta con una atención activa en curso");
        }

        Atencion nuevaAtencion = new Atencion(
                reporte,
                tecnicoLimpio,
                EstadoAtencion.PENDIENTE,
                observacionesLimpias,
                LocalDateTime.now()
        );

        return AtencionResponseDTO.fromDomain(atencionRepository.save(nuevaAtencion));
    }

    @Override
    @Transactional(readOnly = true)
    public List<AtencionResponseDTO> listarTodas() {
        return atencionRepository.findAll().stream()
                .map(AtencionResponseDTO::fromDomain)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AtencionResponseDTO> listarPorEstado(EstadoAtencion estado) {
        if (estado == null) {
            throw new ReglaNegocioAtencionException("El estado de filtro no puede ser nulo");
        }
        return atencionRepository.findByEstado(estado).stream()
                .map(AtencionResponseDTO::fromDomain)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AtencionResponseDTO> listarPorReporte(Long reporteId) {
        if (reporteId == null) {
            throw new ReglaNegocioAtencionException("El ID del reporte no puede ser nulo");
        }
        return atencionRepository.findByReporteId(reporteId).stream()
                .map(AtencionResponseDTO::fromDomain)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AtencionResponseDTO> listarPorTecnico(String tecnico) {
        if (tecnico == null || tecnico.isBlank()) {
            throw new ReglaNegocioAtencionException("El nombre del técnico no puede estar vacío");
        }
        return atencionRepository.findByTecnicoEncargado(tecnico.trim()).stream()
                .map(AtencionResponseDTO::fromDomain)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public AtencionResponseDTO buscarPorId(Long id) {
        if (id == null) {
            throw new ReglaNegocioAtencionException("El ID de la atención no puede ser nulo");
        }
        return atencionRepository.findById(id)
                .map(AtencionResponseDTO::fromDomain)
                .orElseThrow(() -> new AtencionNoEncontradaException(
                        "No se encontró la atención con ID: " + id));
    }

    @Override
    @Transactional
    public AtencionResponseDTO actualizarEstado(Long id, ActualizarEstadoAtencionDTO dto) {
        if (id == null) {
            throw new ReglaNegocioAtencionException("El ID de la atención no puede ser nulo");
        }
        if (dto == null || dto.getNuevoEstado() == null) {
            throw new ReglaNegocioAtencionException("El nuevo estado es obligatorio");
        }

        Atencion atencion = atencionRepository.findById(id)
                .orElseThrow(() -> new AtencionNoEncontradaException(
                        "No se encontró la atención con ID: " + id));

        // Solo el técnico asignado puede actualizar el estado
        if (dto.getSolicitadoPor() != null && !dto.getSolicitadoPor().isBlank()) {
            if (!atencion.getTecnicoEncargado().equalsIgnoreCase(dto.getSolicitadoPor().trim())) {
                throw new ReglaNegocioAtencionException(
                        "Solo el técnico encargado '" + atencion.getTecnicoEncargado()
                        + "' puede modificar el estado de esta atención");
            }
        }

        validarTransicion(atencion.getEstado(), dto.getNuevoEstado());

        atencion.setEstado(dto.getNuevoEstado());

        if (dto.getObservaciones() != null && !dto.getObservaciones().isBlank()) {
            String obsActualizadas = dto.getObservaciones().trim();
            if (obsActualizadas.length() > OBSERVACIONES_MAX_LONGITUD) {
                throw new ReglaNegocioAtencionException(
                        "Las observaciones no pueden superar los " + OBSERVACIONES_MAX_LONGITUD + " caracteres");
            }
            atencion.setObservaciones(obsActualizadas);
        }
        if (dto.getNuevoEstado() == EstadoAtencion.EN_ATENCION && atencion.getFechaInicioAtencion() == null) {
            atencion.setFechaInicioAtencion(LocalDateTime.now());
        }
        if (dto.getNuevoEstado() == EstadoAtencion.RESUELTO) {
            if (atencion.getFechaInicioAtencion() == null) {
                atencion.setFechaInicioAtencion(atencion.getFechaRegistro());
            }
            if (dto.getEvidenciaResolucion() != null && !dto.getEvidenciaResolucion().isBlank()) {
                String evidencia = dto.getEvidenciaResolucion().trim();
                if (!evidencia.startsWith("data:image/")) {
                    throw new ReglaNegocioAtencionException(
                            "La evidencia fotográfica debe ser una imagen válida codificada en Base64.");
                }
                atencion.setEvidenciaResolucion(evidencia);
            }
            atencion.setFechaResolucion(LocalDateTime.now());
        }

        // Sincronización transversal: Atencion -> Reporte -> Aula
        Reporte reporte = atencion.getReporte();
        if (reporte != null) {
            if (dto.getNuevoEstado() == EstadoAtencion.EN_ATENCION) {
                reporte.setEstado(EstadoReporte.EN_ATENCION);
                reporteRepository.save(reporte);
                if (aulaRepository != null && reporte.getAula() != null) {
                    Aula aula = reporte.getAula();
                    aula.setEstado("Mantenimiento");
                    aulaRepository.save(aula);
                }
            } else if (dto.getNuevoEstado() == EstadoAtencion.RESUELTO) {
                reporte.setEstado(EstadoReporte.RESUELTO);
                reporteRepository.save(reporte);
                if (aulaRepository != null && reporte.getAula() != null) {
                    Aula aula = reporte.getAula();
                    long activosRestantes = reporteRepository.countByAula_IdAndEstadoNotAndIdNot(
                            aula.getId(),
                            EstadoReporte.RESUELTO,
                            reporte.getId()
                    );
                    if (activosRestantes == 0) {
                        aula.setEstado("Disponible");
                        aulaRepository.save(aula);
                    }
                }
            }
        }

        Atencion atencionActualizada = atencionRepository.save(atencion);
        if (notificacionService != null && reporte != null && reporte.getAula() != null) {
            TipoNotificacion tipoNotificacion = dto.getNuevoEstado() == EstadoAtencion.EN_ATENCION
                    ? TipoNotificacion.ATENCION_INICIADA
                    : TipoNotificacion.INCIDENCIA_RESUELTA;
            notificacionService.notificarSuscriptores(
                    reporte.getAula().getId(),
                    reporte.getAula().getCodigo(),
                    reporte.getId(),
                    reporte.getTipoProblema().name(),
                    tipoNotificacion);
        }
        return AtencionResponseDTO.fromDomain(atencionActualizada);
    }

    private void validarTransicion(EstadoAtencion actual, EstadoAtencion nuevo) {
        boolean valida = switch (actual) {
            case PENDIENTE   -> nuevo == EstadoAtencion.EN_ATENCION;
            case EN_ATENCION -> nuevo == EstadoAtencion.RESUELTO;
            case RESUELTO    -> false;
        };
        if (!valida) {
            throw new ReglaNegocioAtencionException(
                    "Transición inválida: no se puede pasar de '" + actual + "' a '" + nuevo + "'. "
                    + "Flujo permitido: PENDIENTE → EN_ATENCION → RESUELTO");
        }
    }
}
