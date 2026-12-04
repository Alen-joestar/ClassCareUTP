package com.utp.herDesarrollo.reportes.e2e;

import com.jayway.jsonpath.JsonPath;
import com.utp.herDesarrollo.aulas.model.Aula;
import com.utp.herDesarrollo.aulas.repository.AulaRepository;
import com.utp.herDesarrollo.reportes.domain.model.EstadoReporte;
import com.utp.herDesarrollo.reportes.domain.model.Prioridad;
import com.utp.herDesarrollo.reportes.domain.model.Reporte;
import com.utp.herDesarrollo.reportes.domain.repository.ReporteRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
@DisplayName("Semana 15 - Verificación End-to-End (Angular Contract -> Spring Boot -> JPA/BD)")
class ReporteEndToEndIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ReporteRepository reporteRepository;

    @Autowired
    private AulaRepository aulaRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        if (!aulaRepository.existsByCodigo("A-101")) {
            aulaRepository.save(new Aula(null, "A-101", "Pabellón A • Piso 1", 40, "Disponible"));
        }
        if (!aulaRepository.existsByCodigo("LAB-302")) {
            aulaRepository.save(new Aula(null, "LAB-302", "Pabellón C • Piso 3", 30, "Disponible"));
        }
    }

    private String obtenerTokenJwt(String username, String password) throws Exception {
        String loginJson = """
                {
                    "username": "%s",
                    "password": "%s"
                }
                """.formatted(username, password);

        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.tipo", is("Bearer")))
                .andReturn();

        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    @Test
    @DisplayName("E2E 1: Flujo operativo completo de 3 etapas (PENDIENTE -> EN_ATENCION -> RESUELTO), sincronización de Aula y bloqueo de reporte cerrado")
    void debeEjecutarCicloOperativoCompletoDeTresEtapasYSincronizarAula() throws Exception {

        mockMvc.perform(get("/api/aulas"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.codigo == 'A-101')].estado", contains("Disponible")));

        String crearReporteJson = """
                {
                    "aulaId": "A-101",
                    "tipoProblema": "TECNOLOGICO",
                    "descripcion": "El proyector multimedia no detecta señal HDMI en el escritorio docente.",
                    "prioridad": "ALTA"
                }
                """;

        MvcResult postResult = mockMvc.perform(post("/api/reportes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(crearReporteJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id", notNullValue()))
                .andExpect(jsonPath("$.aulaId", is("A-101")))
                .andExpect(jsonPath("$.aulaUbicacion", is("Pabellón A • Piso 1")))
                .andExpect(jsonPath("$.estado", is("PENDIENTE")))
                .andExpect(jsonPath("$.prioridad", is("ALTA")))
                .andReturn();

        Long reporteId = ((Number) JsonPath.read(postResult.getResponse().getContentAsString(), "$.id")).longValue();

        Aula aulaTrasCreacion = aulaRepository.findByCodigoIgnoreCase("A-101").orElseThrow();
        assertEquals("Mantenimiento", aulaTrasCreacion.getEstado());

        mockMvc.perform(post("/api/reportes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(crearReporteJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Ya existe un reporte activo")));

        String tokenTecnico = obtenerTokenJwt("tecnico", "tecnico123");

        String pasarAEnAtencionJson = """
                {
                    "descripcion": "Técnico revisando cableado HDMI y matriz de video del proyector.",
                    "tipoProblema": "TECNOLOGICO",
                    "prioridad": "ALTA",
                    "estado": "EN_ATENCION"
                }
                """;

        mockMvc.perform(put("/api/reportes/" + reporteId)
                        .header("Authorization", "Bearer " + tokenTecnico)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(pasarAEnAtencionJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado", is("EN_ATENCION")));

        String pasarAResueltoJson = """
                {
                    "descripcion": "Transceptor HDMI reemplazado y señal de video verificada al 100%.",
                    "tipoProblema": "TECNOLOGICO",
                    "prioridad": "ALTA",
                    "estado": "RESUELTO"
                }
                """;

        mockMvc.perform(put("/api/reportes/" + reporteId)
                        .header("Authorization", "Bearer " + tokenTecnico)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(pasarAResueltoJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado", is("RESUELTO")));

        Aula aulaTrasResolucion = aulaRepository.findByCodigoIgnoreCase("A-101").orElseThrow();
        assertEquals("Disponible", aulaTrasResolucion.getEstado());

        String intentoEditarCerradoJson = """
                {
                    "descripcion": "Intento de alterar expediente histórico ya cerrado.",
                    "tipoProblema": "TECNOLOGICO",
                    "prioridad": "BAJA",
                    "estado": "RESUELTO"
                }
                """;

        mockMvc.perform(put("/api/reportes/" + reporteId)
                        .header("Authorization", "Bearer " + tokenTecnico)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(intentoEditarCerradoJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("resuelto y cerrado")));
    }

    @Test
    @DisplayName("E2E 2: Control de acceso RBAC en eliminación (DELETE /api/reportes/{id}) exclusivo para ROLE_ADMIN y liberación de Aula")
    void debePermitirEliminacionSoloAAdminYLiberarAulaAsociada() throws Exception {

        String crearJson = """
                {
                    "aulaId": "LAB-302",
                    "tipoProblema": "ELECTRICO",
                    "descripcion": "Diferencial eléctrico salta en la bancada norte del laboratorio.",
                    "prioridad": "ALTA"
                }
                """;

        MvcResult postResult = mockMvc.perform(post("/api/reportes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(crearJson))
                .andExpect(status().isCreated())
                .andReturn();

        Long reporteId = ((Number) JsonPath.read(postResult.getResponse().getContentAsString(), "$.id")).longValue();
        assertEquals("Mantenimiento", aulaRepository.findByCodigoIgnoreCase("LAB-302").orElseThrow().getEstado());

        mockMvc.perform(delete("/api/reportes/" + reporteId))
                .andExpect(status().isUnauthorized());

        String tokenTecnico = obtenerTokenJwt("tecnico", "tecnico123");
        mockMvc.perform(delete("/api/reportes/" + reporteId)
                        .header("Authorization", "Bearer " + tokenTecnico))
                .andExpect(status().isForbidden());

        String tokenAdmin = obtenerTokenJwt("admin", "admin123");
        mockMvc.perform(delete("/api/reportes/" + reporteId)
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNoContent());

        assertFalse(reporteRepository.existsById(reporteId));
        assertEquals("Disponible", aulaRepository.findByCodigoIgnoreCase("LAB-302").orElseThrow().getEstado());
    }

    @Test
    @DisplayName("E2E 3: Consulta con JOIN FETCH y enriquecimiento de DTO (aulaInternoId y aulaUbicacion) para tarjetas de Angular")
    void debeRetornarDtoEnriquecidoConDatosDelAulaEnConsultas() throws Exception {
        Aula aula = aulaRepository.findByCodigoIgnoreCase("A-101").orElseThrow();
        Reporte guardado = reporteRepository.save(new Reporte(
                aula,
                com.utp.herDesarrollo.reportes.domain.model.TipoProblema.MOBILIARIO,
                "Cuatro carpetas con respaldar suelto cerca de la puerta.",
                Prioridad.MEDIA,
                EstadoReporte.PENDIENTE,
                java.time.LocalDateTime.now()
        ));

        mockMvc.perform(get("/api/reportes/" + guardado.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(guardado.getId().intValue())))
                .andExpect(jsonPath("$.aulaId", is("A-101")))
                .andExpect(jsonPath("$.aulaInternoId", is(aula.getId().intValue())))
                .andExpect(jsonPath("$.aulaUbicacion", is("Pabellón A • Piso 1")))
                .andExpect(jsonPath("$.tipoProblema", is("MOBILIARIO")))
                .andExpect(jsonPath("$.prioridad", is("MEDIA")))
                .andExpect(jsonPath("$.estado", is("PENDIENTE")));
    }
}
