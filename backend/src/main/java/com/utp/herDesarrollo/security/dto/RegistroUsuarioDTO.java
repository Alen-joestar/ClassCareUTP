package com.utp.herDesarrollo.security.dto;

public record RegistroUsuarioDTO(
        String username,
        String nombreCompleto,
        String correo,
        String password,
        String rol,
        String especialidad
) {
}
