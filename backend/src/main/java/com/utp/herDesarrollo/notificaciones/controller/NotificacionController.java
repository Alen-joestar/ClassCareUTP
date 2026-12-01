package com.utp.herDesarrollo.notificaciones.controller;

import com.utp.herDesarrollo.notificaciones.dto.ActualizarSuscripcionesDTO;
import com.utp.herDesarrollo.notificaciones.dto.NotificacionResponseDTO;
import com.utp.herDesarrollo.notificaciones.dto.SuscripcionAulaDTO;
import com.utp.herDesarrollo.notificaciones.service.NotificacionEventStream;
import com.utp.herDesarrollo.notificaciones.service.NotificacionService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notificaciones")
public class NotificacionController {

    private final NotificacionService notificacionService;
    private final NotificacionEventStream eventStream;

    public NotificacionController(
            NotificacionService notificacionService,
            NotificacionEventStream eventStream) {
        this.notificacionService = notificacionService;
        this.eventStream = eventStream;
    }

    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter escuchar(Principal principal) {
        return eventStream.suscribir(principal.getName());
    }

    @GetMapping
    public ResponseEntity<List<NotificacionResponseDTO>> listar(Principal principal) {
        return ResponseEntity.ok(notificacionService.listar(principal.getName()));
    }

    @GetMapping("/no-leidas")
    public ResponseEntity<Map<String, Long>> contarNoLeidas(Principal principal) {
        return ResponseEntity.ok(Map.of("total", notificacionService.contarNoLeidas(principal.getName())));
    }

    @PatchMapping("/{id}/leer")
    public ResponseEntity<NotificacionResponseDTO> marcarLeida(
            @PathVariable Long id,
            Principal principal) {
        return ResponseEntity.ok(notificacionService.marcarLeida(id, principal.getName()));
    }

    @PatchMapping("/leer-todas")
    public ResponseEntity<Void> marcarTodasLeidas(Principal principal) {
        notificacionService.marcarTodasLeidas(principal.getName());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/aulas-seguidas")
    public ResponseEntity<List<SuscripcionAulaDTO>> listarAulasSeguidas(Principal principal) {
        return ResponseEntity.ok(notificacionService.listarAulasSeguidas(principal.getName()));
    }

    @PutMapping("/aulas-seguidas")
    public ResponseEntity<List<SuscripcionAulaDTO>> actualizarAulasSeguidas(
            @RequestBody ActualizarSuscripcionesDTO solicitud,
            Principal principal) {
        return ResponseEntity.ok(
                notificacionService.actualizarAulasSeguidas(
                        principal.getName(), solicitud == null ? null : solicitud.aulaIds()));
    }
}
