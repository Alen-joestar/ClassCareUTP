package com.utp.herDesarrollo.notificaciones.service;

import com.utp.herDesarrollo.aulas.model.Aula;
import com.utp.herDesarrollo.aulas.repository.AulaRepository;
import com.utp.herDesarrollo.notificaciones.dto.NotificacionResponseDTO;
import com.utp.herDesarrollo.notificaciones.dto.SuscripcionAulaDTO;
import com.utp.herDesarrollo.notificaciones.model.Notificacion;
import com.utp.herDesarrollo.notificaciones.model.SuscripcionAula;
import com.utp.herDesarrollo.notificaciones.model.TipoNotificacion;
import com.utp.herDesarrollo.notificaciones.repository.NotificacionRepository;
import com.utp.herDesarrollo.notificaciones.repository.SuscripcionAulaRepository;
import com.utp.herDesarrollo.security.model.RolUsuario;
import com.utp.herDesarrollo.security.model.Usuario;
import com.utp.herDesarrollo.security.repository.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificacionServiceTest {

    @Mock
    private NotificacionRepository notificacionRepository;

    @Mock
    private SuscripcionAulaRepository suscripcionRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private AulaRepository aulaRepository;

    @Mock
    private NotificacionEventStream eventStream;

    @Captor
    private ArgumentCaptor<Iterable<Notificacion>> notificaciones;

    @Captor
    private ArgumentCaptor<Iterable<SuscripcionAula>> nuevasSuscripciones;

    @Captor
    private ArgumentCaptor<Iterable<SuscripcionAula>> suscripcionesEliminadas;

    private NotificacionService service;

    private Usuario usuario;
    private Aula aula;

    @BeforeEach
    void setUp() {
        service = new NotificacionService(
                notificacionRepository, suscripcionRepository, usuarioRepository, aulaRepository, eventStream);
        usuario = new Usuario("alumno01", "Usuario de prueba", "alumno01@utp.edu.pe",
                "hashed", RolUsuario.ALUMNO, null);
        usuario.setId(5L);
        aula = new Aula(10L, "A-101", "Pabellón A", 30, "Disponible");
    }

    @Test
    void creaNotificacionesSoloParaUsuariosSuscritosAlAulaDelEvento() {
        Usuario otroUsuario = new Usuario("alumno02", "Otra persona", "alumno02@utp.edu.pe",
                "hashed", RolUsuario.ALUMNO, null);
        when(suscripcionRepository.findAllByAula_Id(10L)).thenReturn(List.of(
                new SuscripcionAula(usuario, aula),
                new SuscripcionAula(otroUsuario, aula)
        ));
        when(notificacionRepository.saveAll(anyList())).thenAnswer(invocation -> invocation.getArgument(0));

        service.notificarSuscriptores(
                10L, "A-101", 42L, "TECNOLOGICO", TipoNotificacion.NUEVO_REPORTE);

        verify(notificacionRepository).saveAll(notificaciones.capture());
        List<Notificacion> guardadas = toList(notificaciones.getValue());
        assertEquals(2, guardadas.size());
        assertTrue(guardadas.stream().allMatch(item -> item.getReporteId().equals(42L)));
        assertTrue(guardadas.stream().allMatch(item -> item.getTipo() == TipoNotificacion.NUEVO_REPORTE));
        assertTrue(guardadas.stream().allMatch(item -> item.getTitulo().contains("A-101")));
        verify(eventStream).publicar(eq("alumno01"), any(NotificacionResponseDTO.class));
        verify(eventStream).publicar(eq("alumno02"), any(NotificacionResponseDTO.class));
    }

    @Test
    void rechazaSuscripcionesSiAlgunAulaNoExisteSinBorrarLasActuales() {
        when(usuarioRepository.findByUsernameIgnoreCase("alumno01")).thenReturn(Optional.of(usuario));
        when(aulaRepository.findAllById(List.of(10L, 11L))).thenReturn(List.of(aula));

        assertThrows(ResponseStatusException.class,
                () -> service.actualizarAulasSeguidas("alumno01", List.of(10L, 11L)));

        verify(suscripcionRepository, never()).deleteAll(anyList());
        verify(suscripcionRepository, never()).saveAll(any());
    }

    @Test
    void conservaLasSuscripcionesExistentesAlAgregarOtraAula() {
        Aula nuevaAula = new Aula(11L, "A-102", "Pabellón A", 25, "Disponible");
        when(usuarioRepository.findByUsernameIgnoreCase("alumno01")).thenReturn(Optional.of(usuario));
        when(aulaRepository.findAllById(List.of(10L, 11L))).thenReturn(List.of(aula, nuevaAula));
        when(suscripcionRepository.findAllByUsuario_UsernameIgnoreCaseOrderByAula_CodigoAsc("alumno01"))
                .thenReturn(List.of(new SuscripcionAula(usuario, aula)));
        when(suscripcionRepository.saveAll(anyList())).thenAnswer(invocation -> invocation.getArgument(0));

        List<SuscripcionAulaDTO> resultado =
                service.actualizarAulasSeguidas("alumno01", List.of(10L, 11L));

        verify(suscripcionRepository).saveAll(nuevasSuscripciones.capture());
        List<SuscripcionAula> guardadas = toList(nuevasSuscripciones.getValue());
        assertEquals(1, guardadas.size());
        assertEquals(11L, guardadas.get(0).getAula().getId());
        assertEquals(2, resultado.size());
        verify(suscripcionRepository, never()).deleteAll(anyList());
    }

    @Test
    void eliminaSoloElAulaQueSeDejoDeSeguir() {
        Aula otraAula = new Aula(11L, "A-102", "Pabellón A", 25, "Disponible");
        SuscripcionAula suscripcionAEliminar = new SuscripcionAula(usuario, aula);
        when(usuarioRepository.findByUsernameIgnoreCase("alumno01")).thenReturn(Optional.of(usuario));
        when(aulaRepository.findAllById(List.of(11L))).thenReturn(List.of(otraAula));
        when(suscripcionRepository.findAllByUsuario_UsernameIgnoreCaseOrderByAula_CodigoAsc("alumno01"))
                .thenReturn(List.of(suscripcionAEliminar, new SuscripcionAula(usuario, otraAula)));

        List<SuscripcionAulaDTO> resultado =
                service.actualizarAulasSeguidas("alumno01", List.of(11L));

        verify(suscripcionRepository).deleteAll(suscripcionesEliminadas.capture());
        assertEquals(List.of(suscripcionAEliminar), toList(suscripcionesEliminadas.getValue()));
        verify(suscripcionRepository, never()).saveAll(any());
        assertEquals(List.of(11L), resultado.stream().map(SuscripcionAulaDTO::aulaId).toList());
    }

    private <T> List<T> toList(Iterable<T> items) {
        List<T> resultado = new java.util.ArrayList<>();
        items.forEach(resultado::add);
        return resultado;
    }
}
