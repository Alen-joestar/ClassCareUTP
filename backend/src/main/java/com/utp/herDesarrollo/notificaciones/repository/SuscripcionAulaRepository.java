package com.utp.herDesarrollo.notificaciones.repository;

import com.utp.herDesarrollo.notificaciones.model.SuscripcionAula;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SuscripcionAulaRepository extends JpaRepository<SuscripcionAula, Long> {

    List<SuscripcionAula> findAllByUsuario_UsernameIgnoreCaseOrderByAula_CodigoAsc(String username);

    List<SuscripcionAula> findAllByAula_Id(Long aulaId);

    void deleteAllByAula_Id(Long aulaId);
}
