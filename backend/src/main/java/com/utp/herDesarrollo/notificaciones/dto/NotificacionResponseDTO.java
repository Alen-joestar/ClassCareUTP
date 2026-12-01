package com.utp.herDesarrollo.notificaciones.dto;

import java.time.LocalDateTime;

public record NotificacionResponseDTO(
        Long id,
        String tipo,
        Long reporteId,
        String aulaCodigo,
        String titulo,
        String mensaje,
        LocalDateTime fechaRegistro,
        boolean leida
) {
}
