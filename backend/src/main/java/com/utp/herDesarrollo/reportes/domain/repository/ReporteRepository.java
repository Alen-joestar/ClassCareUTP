package com.utp.herDesarrollo.reportes.domain.repository;

import com.utp.herDesarrollo.reportes.domain.model.EstadoReporte;
import com.utp.herDesarrollo.reportes.domain.model.Prioridad;
import com.utp.herDesarrollo.reportes.domain.model.Reporte;
import com.utp.herDesarrollo.reportes.domain.model.TipoProblema;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ReporteRepository extends JpaRepository<Reporte, Long> {

    @Override
    @Query("SELECT r FROM Reporte r JOIN FETCH r.aula ORDER BY r.fechaRegistro DESC")
    List<Reporte> findAll();

    @Query("SELECT r FROM Reporte r JOIN FETCH r.aula WHERE UPPER(r.aula.codigo) = UPPER(:aulaId) ORDER BY r.fechaRegistro DESC")
    List<Reporte> findByAulaId(@Param("aulaId") String aulaId);

    @Query("SELECT r FROM Reporte r JOIN FETCH r.aula WHERE r.prioridad = :prioridad ORDER BY r.fechaRegistro DESC")
    List<Reporte> findByPrioridad(@Param("prioridad") Prioridad prioridad);

    @Query("SELECT r FROM Reporte r JOIN FETCH r.aula WHERE UPPER(r.aula.codigo) = UPPER(:aulaId) AND r.prioridad = :prioridad ORDER BY r.fechaRegistro DESC")
    List<Reporte> findByAulaIdAndPrioridad(@Param("aulaId") String aulaId, @Param("prioridad") Prioridad prioridad);

    List<Reporte> findByAula_IdOrderByFechaRegistroDesc(Long aulaId);

    boolean existsByAula_Id(Long aulaId);

    boolean existsByAula_IdAndEstado(Long aulaId, EstadoReporte estado);

    boolean existsByAula_IdAndEstadoNot(Long aulaId, EstadoReporte estado);

    boolean existsByAula_IdAndEstadoNotAndPrioridad(
            Long aulaId, EstadoReporte estado, Prioridad prioridad);

    long countByAula_IdAndEstadoNotAndIdNot(Long aulaId, EstadoReporte estado, Long id);

    long countByAula_IdAndEstadoNot(Long aulaId, EstadoReporte estado);

    boolean existsByAula_IdAndTipoProblemaAndEstadoNot(Long aulaId, TipoProblema tipoProblema, EstadoReporte estado);

    boolean existsByAula_IdAndTipoProblemaAndEstadoNotAndIdNot(Long aulaId, TipoProblema tipoProblema, EstadoReporte estado, Long id);
}
