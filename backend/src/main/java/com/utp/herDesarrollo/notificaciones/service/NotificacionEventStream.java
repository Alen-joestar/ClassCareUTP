package com.utp.herDesarrollo.notificaciones.service;

import com.utp.herDesarrollo.notificaciones.dto.NotificacionResponseDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class NotificacionEventStream {

    private static final Logger logger = LoggerFactory.getLogger(NotificacionEventStream.class);
    private final ConcurrentHashMap<String, Set<SseEmitter>> conexiones = new ConcurrentHashMap<>();

    public SseEmitter suscribir(String username) {
        String clave = normalizar(username);
        SseEmitter emitter = new SseEmitter(0L);
        conexiones.computeIfAbsent(clave, ignored -> ConcurrentHashMap.newKeySet()).add(emitter);

        Runnable remover = () -> removerConexion(clave, emitter);
        emitter.onCompletion(remover);
        emitter.onTimeout(remover);
        emitter.onError(error -> remover.run());
        try {
            emitter.send(SseEmitter.event().name("conectado").data("ok"));
        } catch (IOException error) {
            remover.run();
            emitter.completeWithError(error);
            logger.debug("No se pudo iniciar una conexión SSE de notificaciones.", error);
        }
        return emitter;
    }

    public void publicar(String username, NotificacionResponseDTO notificacion) {
        Set<SseEmitter> suscriptores = conexiones.get(normalizar(username));
        if (suscriptores == null) {
            return;
        }

        for (SseEmitter emitter : suscriptores) {
            try {
                emitter.send(SseEmitter.event().name("notificacion").data(notificacion));
            } catch (IOException | IllegalStateException error) {
                logger.debug("Cerrando una conexión SSE de notificaciones que ya no está disponible.");
                removerConexion(normalizar(username), emitter);
                emitter.completeWithError(error);
            }
        }
    }

    private void removerConexion(String username, SseEmitter emitter) {
        Set<SseEmitter> suscriptores = conexiones.get(username);
        if (suscriptores != null) {
            suscriptores.remove(emitter);
            if (suscriptores.isEmpty()) {
                conexiones.remove(username, suscriptores);
            }
        }
    }

    private String normalizar(String username) {
        return username.toLowerCase(Locale.ROOT);
    }
}
