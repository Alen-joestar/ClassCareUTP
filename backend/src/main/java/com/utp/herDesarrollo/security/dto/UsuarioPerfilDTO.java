package com.utp.herDesarrollo.security.dto;

import java.time.LocalDateTime;
import java.util.List;

public record UsuarioPerfilDTO(
        Long id,
        String username,
        String nombreCompleto,
        String correo,
        String rol,
        List<String> roles,
        String especialidad,
        boolean activo,
        LocalDateTime fechaRegistro
) {
}
