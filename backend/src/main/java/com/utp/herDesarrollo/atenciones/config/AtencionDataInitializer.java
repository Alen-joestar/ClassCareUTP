package com.utp.herDesarrollo.atenciones.config;

import com.utp.herDesarrollo.atenciones.model.Atencion;
import com.utp.herDesarrollo.atenciones.model.EstadoAtencion;
import com.utp.herDesarrollo.atenciones.repository.AtencionRepository;
import com.utp.herDesarrollo.reportes.domain.model.Reporte;
import com.utp.herDesarrollo.reportes.domain.repository.ReporteRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Inicializador automático de órdenes de atención técnica para entornos limpios (Docker o BD nueva).
 * Se ejecuta tras ApplicationReadyEvent para garantizar que ReporteDataInitializer ya haya creado los reportes base.
 */
@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = true)
public class AtencionDataInitializer {

    private static final Logger log = LoggerFactory.getLogger(AtencionDataInitializer.class);

    private final AtencionRepository atencionRepository;
    private final ReporteRepository reporteRepository;

    public AtencionDataInitializer(
            AtencionRepository atencionRepository,
            ReporteRepository reporteRepository) {
        this.atencionRepository = atencionRepository;
        this.reporteRepository = reporteRepository;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void inicializarAtencionesBase() {
        if (atencionRepository.count() > 0) {
            return;
        }

        List<Reporte> reportes = reporteRepository.findAll();
        if (reportes.isEmpty()) {
            return;
        }

        LocalDateTime ahora = LocalDateTime.now();

        // Se dejan reportes pendientes como A-101 libres para demostración de triaje en bandeja superior.
        crearSemilla(
                reportes,
                "B-204",
                "Soporte Técnico UTP",
                EstadoAtencion.PENDIENTE,
                "Revisión programada de cuatro carpetas con respaldar suelto en el sector posterior.",
                ahora.minusMinutes(25),
                null,
                null
        );

        crearSemilla(
                reportes,
                "LAB-302",
                "Soporte Técnico UTP",
                EstadoAtencion.EN_ATENCION,
                "Especialista inspeccionando diferencial eléctrico y carga de la bancada norte.",
                ahora.minusMinutes(65),
                ahora.minusMinutes(45),
                null
        );

        crearSemilla(
                reportes,
                "A-305",
                "Carlos Mendoza",
                EstadoAtencion.EN_ATENCION,
                "Mantenimiento en curso: limpieza de bandeja de condensado y drenaje de aire acondicionado.",
                ahora.minusHours(5),
                ahora.minusHours(4),
                null
        );

        crearSemilla(
                reportes,
                "LAB-104",
                "Elena Gómez",
                EstadoAtencion.RESUELTO,
                "Actualización de firmware y calibración de Access Point Wi-Fi completadas. [Solución: Reemplazo de componente - Cable UTP Cat6]",
                ahora.minusDays(2).minusMinutes(60),
                ahora.minusDays(2).minusMinutes(45),
                ahora.minusDays(2)
        );

        log.info("PostgreSQL ClassCare Campus: Órdenes iniciales de atención sembradas para demostración operativa.");
    }

    private void crearSemilla(
            List<Reporte> reportes,
            String codigoAula,
            String tecnico,
            EstadoAtencion estado,
            String observaciones,
            LocalDateTime fechaRegistro,
            LocalDateTime fechaInicioAtencion,
            LocalDateTime fechaResolucion) {
        Optional<Reporte> reporteOpt = reportes.stream()
                .filter(r -> r.getAula() != null && codigoAula.equalsIgnoreCase(r.getAula().getCodigo()))
                .findFirst();

        if (reporteOpt.isEmpty()) {
            return;
        }

        Atencion atencion = new Atencion(reporteOpt.get(), tecnico, estado, observaciones, fechaRegistro);
        atencion.setFechaInicioAtencion(fechaInicioAtencion);
        atencion.setFechaResolucion(fechaResolucion);
        atencionRepository.save(atencion);
    }
}
