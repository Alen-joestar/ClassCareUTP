package com.utp.herDesarrollo.atenciones.config;

import com.utp.herDesarrollo.atenciones.model.Atencion;
import com.utp.herDesarrollo.atenciones.model.EstadoAtencion;
import com.utp.herDesarrollo.atenciones.repository.AtencionRepository;
import com.utp.herDesarrollo.aulas.model.Aula;
import com.utp.herDesarrollo.reportes.domain.model.EstadoReporte;
import com.utp.herDesarrollo.reportes.domain.model.Prioridad;
import com.utp.herDesarrollo.reportes.domain.model.Reporte;
import com.utp.herDesarrollo.reportes.domain.model.TipoProblema;
import com.utp.herDesarrollo.reportes.domain.repository.ReporteRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Pruebas unitarias - AtencionDataInitializer")
class AtencionDataInitializerTest {

    @Mock
    private AtencionRepository atencionRepository;

    @Mock
    private ReporteRepository reporteRepository;

    @InjectMocks
    private AtencionDataInitializer initializer;

    @Test
    @DisplayName("No debe sembrar órdenes si la base de datos ya tiene registros")
    void noDebeSembrarCuandoYaExistenAtenciones() {
        when(atencionRepository.count()).thenReturn(2L);

        initializer.inicializarAtencionesBase();

        verify(reporteRepository, never()).findAll();
        verify(atencionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Debe sembrar órdenes base cuando atenciones está vacía y existen reportes")
    void debeSembrarOrdenesBaseEnEntornoLimpio() {
        when(atencionRepository.count()).thenReturn(0L);
        List<Reporte> reportes = List.of(
                crearReporte("B-204", TipoProblema.MOBILIARIO, Prioridad.MEDIA, EstadoReporte.PENDIENTE),
                crearReporte("LAB-302", TipoProblema.ELECTRICO, Prioridad.ALTA, EstadoReporte.EN_ATENCION),
                crearReporte("A-305", TipoProblema.INFRAESTRUCTURA, Prioridad.MEDIA, EstadoReporte.EN_ATENCION),
                crearReporte("LAB-104", TipoProblema.TECNOLOGICO, Prioridad.BAJA, EstadoReporte.RESUELTO)
        );
        when(reporteRepository.findAll()).thenReturn(reportes);

        initializer.inicializarAtencionesBase();

        ArgumentCaptor<Atencion> captor = ArgumentCaptor.forClass(Atencion.class);
        verify(atencionRepository, times(4)).save(captor.capture());

        List<Atencion> guardadas = captor.getAllValues();
        assertEquals(EstadoAtencion.PENDIENTE, guardadas.get(0).getEstado());
        assertNull(guardadas.get(0).getFechaInicioAtencion());
        assertEquals(EstadoAtencion.EN_ATENCION, guardadas.get(1).getEstado());
        assertNotNull(guardadas.get(1).getFechaInicioAtencion());
        assertEquals(EstadoAtencion.EN_ATENCION, guardadas.get(2).getEstado());
        assertNotNull(guardadas.get(2).getFechaInicioAtencion());
        assertEquals(EstadoAtencion.RESUELTO, guardadas.get(3).getEstado());
        assertNotNull(guardadas.get(3).getFechaInicioAtencion());
        assertNotNull(guardadas.get(3).getFechaResolucion());
    }

    private Reporte crearReporte(String codigoAula, TipoProblema tipo, Prioridad prioridad, EstadoReporte estado) {
        Aula aula = new Aula(1L, codigoAula, "Campus UTP", 30, "Disponible");
        return new Reporte(aula, tipo, "Descripción de prueba", prioridad, estado, LocalDateTime.now().minusDays(1));
    }
}
