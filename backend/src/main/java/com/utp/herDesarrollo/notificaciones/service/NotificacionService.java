package com.utp.herDesarrollo.notificaciones.service;

import com.utp.herDesarrollo.aulas.model.Aula;
import com.utp.herDesarrollo.notificaciones.dto.NotificacionResponseDTO;
import com.utp.herDesarrollo.notificaciones.dto.SuscripcionAulaDTO;
import com.utp.herDesarrollo.notificaciones.model.Notificacion;
import com.utp.herDesarrollo.notificaciones.model.SuscripcionAula;
import com.utp.herDesarrollo.notificaciones.model.TipoNotificacion;
import com.utp.herDesarrollo.notificaciones.repository.NotificacionRepository;
import com.utp.herDesarrollo.notificaciones.repository.SuscripcionAulaRepository;
import com.utp.herDesarrollo.aulas.repository.AulaRepository;
import com.utp.herDesarrollo.security.model.Usuario;
import com.utp.herDesarrollo.security.repository.UsuarioRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class NotificacionService {

    private final NotificacionRepository notificacionRepository;
    private final SuscripcionAulaRepository suscripcionRepository;
    private final UsuarioRepository usuarioRepository;
    private final AulaRepository aulaRepository;
    private final NotificacionEventStream eventStream;

    public NotificacionService(
            NotificacionRepository notificacionRepository,
            SuscripcionAulaRepository suscripcionRepository,
            UsuarioRepository usuarioRepository,
            AulaRepository aulaRepository,
            NotificacionEventStream eventStream) {
        this.notificacionRepository = notificacionRepository;
        this.suscripcionRepository = suscripcionRepository;
        this.usuarioRepository = usuarioRepository;
        this.aulaRepository = aulaRepository;
        this.eventStream = eventStream;
    }

    @Transactional(readOnly = true)
    public List<NotificacionResponseDTO> listar(String username) {
        return notificacionRepository
                .findTop20ByUsuario_UsernameIgnoreCaseOrderByFechaRegistroDesc(username)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public long contarNoLeidas(String username) {
        return notificacionRepository.countByUsuario_UsernameIgnoreCaseAndFechaLecturaIsNull(username);
    }

    @Transactional
    public NotificacionResponseDTO marcarLeida(Long id, String username) {
        Notificacion notificacion = notificacionRepository
                .findByIdAndUsuario_UsernameIgnoreCase(id, username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notificación no encontrada."));
        if (notificacion.getFechaLectura() == null) {
            notificacion.setFechaLectura(LocalDateTime.now());
        }
        return toResponse(notificacionRepository.save(notificacion));
    }

    @Transactional
    public void marcarTodasLeidas(String username) {
        List<Notificacion> noLeidas = notificacionRepository
                .findAllByUsuario_UsernameIgnoreCaseAndFechaLecturaIsNull(username);
        LocalDateTime ahora = LocalDateTime.now();
        noLeidas.forEach(notificacion -> notificacion.setFechaLectura(ahora));
        notificacionRepository.saveAll(noLeidas);
    }

    @Transactional(readOnly = true)
    public List<SuscripcionAulaDTO> listarAulasSeguidas(String username) {
        return suscripcionRepository
                .findAllByUsuario_UsernameIgnoreCaseOrderByAula_CodigoAsc(username)
                .stream()
                .map(SuscripcionAula::getAula)
                .map(aula -> new SuscripcionAulaDTO(aula.getId(), aula.getCodigo(), aula.getUbicacion()))
                .toList();
    }

    @Transactional
    public List<SuscripcionAulaDTO> actualizarAulasSeguidas(String username, List<Long> aulaIds) {
        if (aulaIds == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debes enviar la lista de aulas.");
        }

        Usuario usuario = usuarioRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión no válida."));
        List<Long> idsUnicos = new LinkedHashSet<>(aulaIds).stream().toList();
        if (idsUnicos.stream().anyMatch(Objects::isNull)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El identificador de aula no es válido.");
        }
        List<Aula> aulas = aulaRepository.findAllById(idsUnicos);
        if (aulas.size() != idsUnicos.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Una o más aulas no existen.");
        }

        List<SuscripcionAula> existentes = suscripcionRepository
                .findAllByUsuario_UsernameIgnoreCaseOrderByAula_CodigoAsc(username);
        List<Long> idsActuales = existentes.stream()
                .map(suscripcion -> suscripcion.getAula().getId())
                .toList();
        List<SuscripcionAula> paraEliminar = existentes.stream()
                .filter(suscripcion -> !idsUnicos.contains(suscripcion.getAula().getId()))
                .toList();
        if (!paraEliminar.isEmpty()) {
            suscripcionRepository.deleteAll(paraEliminar);
        }

        List<SuscripcionAula> nuevas = aulas.stream()
                .filter(aula -> !idsActuales.contains(aula.getId()))
                .map(aula -> new SuscripcionAula(usuario, aula))
                .toList();
        if (!nuevas.isEmpty()) {
            suscripcionRepository.saveAll(nuevas);
        }

        return aulas.stream()
                .sorted(Comparator.comparing(Aula::getCodigo, String.CASE_INSENSITIVE_ORDER))
                .map(aula -> new SuscripcionAulaDTO(aula.getId(), aula.getCodigo(), aula.getUbicacion()))
                .toList();
    }

    @Transactional
    public void eliminarSuscripcionesAula(Long aulaId) {
        suscripcionRepository.deleteAllByAula_Id(aulaId);
    }

    @Transactional
    public void notificarSuscriptores(
            Long aulaId,
            String aulaCodigo,
            Long reporteId,
            String tipoProblema,
            TipoNotificacion tipo) {
        if (aulaId == null || reporteId == null) {
            return;
        }

        List<SuscripcionAula> suscripciones = suscripcionRepository.findAllByAula_Id(aulaId);
        if (suscripciones.isEmpty()) {
            return;
        }

        String titulo = switch (tipo) {
            case NUEVO_REPORTE -> "Nuevo reporte en " + aulaCodigo;
            case ATENCION_INICIADA -> "Atención iniciada en " + aulaCodigo;
            case INCIDENCIA_RESUELTA -> "Problema solucionado en " + aulaCodigo;
        };
        String mensaje = switch (tipo) {
            case NUEVO_REPORTE -> "Se registró una incidencia de tipo "
                    + etiquetaTipoProblema(tipoProblema) + ".";
            case ATENCION_INICIADA -> "Comenzó la atención del reporte #" + reporteId + ".";
            case INCIDENCIA_RESUELTA -> "Se solucionó el problema del reporte #" + reporteId + ".";
        };
        LocalDateTime ahora = LocalDateTime.now();
        List<Notificacion> guardadas = notificacionRepository.saveAll(suscripciones.stream()
                .map(suscripcion -> new Notificacion(
                        suscripcion.getUsuario(), tipo, reporteId, aulaCodigo, titulo, mensaje, ahora))
                .toList());
        List<Map.Entry<String, NotificacionResponseDTO>> eventos = guardadas.stream()
                .map(notificacion -> Map.entry(
                        notificacion.getUsuario().getUsername(),
                        toResponse(notificacion)))
                .toList();
        Runnable publicarEventos = () -> eventos.forEach(evento ->
                eventStream.publicar(evento.getKey(), evento.getValue()));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    publicarEventos.run();
                }
            });
        } else {
            publicarEventos.run();
        }
    }

    private String etiquetaTipoProblema(String tipoProblema) {
        return switch (tipoProblema) {
            case "TECNOLOGICO" -> "tecnológico";
            case "ELECTRICO" -> "eléctrico";
            case "MOBILIARIO" -> "mobiliario";
            case "INFRAESTRUCTURA" -> "infraestructura";
            case "OTRO" -> "general";
            default -> "general";
        };
    }

    private NotificacionResponseDTO toResponse(Notificacion notificacion) {
        return new NotificacionResponseDTO(
                notificacion.getId(),
                notificacion.getTipo().name(),
                notificacion.getReporteId(),
                notificacion.getAulaCodigo(),
                notificacion.getTitulo(),
                notificacion.getMensaje(),
                notificacion.getFechaRegistro(),
                notificacion.getFechaLectura() != null
        );
    }
}
