package com.utp.herDesarrollo.reportes.web;

import com.utp.herDesarrollo.reportes.application.dto.ActualizarReporteDTO;
import com.utp.herDesarrollo.reportes.application.dto.CrearReporteDTO;
import com.utp.herDesarrollo.reportes.application.dto.ReporteResponseDTO;
import com.utp.herDesarrollo.reportes.application.service.ReporteService;
import com.utp.herDesarrollo.reportes.domain.model.Prioridad;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/reportes")
public class ReporteController {

    private final ReporteService reporteService;

    public ReporteController(ReporteService reporteService) {
        this.reporteService = reporteService;
    }

    @GetMapping
    public ResponseEntity<List<ReporteResponseDTO>> listarTodos(
            @RequestParam(required = false) String aulaId,
            @RequestParam(required = false) Prioridad prioridad) {
        if ((aulaId != null && !aulaId.isBlank()) || prioridad != null) {
            List<ReporteResponseDTO> reportes = reporteService.listarConFiltros(aulaId, prioridad);
            return ResponseEntity.ok(reportes);
        }
        List<ReporteResponseDTO> reportes = reporteService.listarTodos();
        return ResponseEntity.ok(reportes);
    }

    @GetMapping("/{id}")
    public ResponseEntity<ReporteResponseDTO> buscarPorId(@PathVariable Long id) {
        ReporteResponseDTO reporte = reporteService.buscarPorId(id);
        return ResponseEntity.ok(reporte);
    }

    @GetMapping("/aula/{aulaId}")
    public ResponseEntity<List<ReporteResponseDTO>> listarPorAula(@PathVariable String aulaId) {
        List<ReporteResponseDTO> reportes = reporteService.listarPorAulaId(aulaId);
        return ResponseEntity.ok(reportes);
    }

    @PostMapping
    public ResponseEntity<ReporteResponseDTO> crearReporte(@RequestBody CrearReporteDTO dto) {
        ReporteResponseDTO creado = reporteService.crearReporte(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(creado);
    }

    @PutMapping("/{id}")
    public ResponseEntity<ReporteResponseDTO> actualizarReporte(@PathVariable Long id, @RequestBody ActualizarReporteDTO dto) {
        ReporteResponseDTO actualizado = reporteService.actualizarReporte(id, dto);
        return ResponseEntity.ok(actualizado);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminarReporte(@PathVariable Long id) {
        reporteService.eliminarReporte(id);
        return ResponseEntity.noContent().build();
    }
}
