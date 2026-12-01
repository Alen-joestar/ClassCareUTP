package com.utp.herDesarrollo.notificaciones.repository;

import com.utp.herDesarrollo.notificaciones.model.Notificacion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NotificacionRepository extends JpaRepository<Notificacion, Long> {

    List<Notificacion> findTop20ByUsuario_UsernameIgnoreCaseOrderByFechaRegistroDesc(String username);

    long countByUsuario_UsernameIgnoreCaseAndFechaLecturaIsNull(String username);

    Optional<Notificacion> findByIdAndUsuario_UsernameIgnoreCase(Long id, String username);

    List<Notificacion> findAllByUsuario_UsernameIgnoreCaseAndFechaLecturaIsNull(String username);
}
