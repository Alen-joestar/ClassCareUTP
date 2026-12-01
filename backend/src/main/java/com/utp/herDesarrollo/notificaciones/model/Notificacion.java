package com.utp.herDesarrollo.notificaciones.model;

import com.utp.herDesarrollo.security.model.Usuario;
import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "notificaciones", indexes = {
        @Index(name = "idx_notificaciones_usuario_fecha", columnList = "usuario_id, fecha_registro")
})
public class Notificacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo", nullable = false, length = 32)
    private TipoNotificacion tipo;

    @Column(name = "reporte_id", nullable = false)
    private Long reporteId;

    @Column(name = "aula_codigo", nullable = false, length = 60)
    private String aulaCodigo;

    @Column(name = "titulo", nullable = false, length = 120)
    private String titulo;

    @Column(name = "mensaje", nullable = false, length = 240)
    private String mensaje;

    @Column(name = "fecha_registro", nullable = false)
    private LocalDateTime fechaRegistro;

    @Column(name = "fecha_lectura")
    private LocalDateTime fechaLectura;

    protected Notificacion() {
    }

    public Notificacion(
            Usuario usuario,
            TipoNotificacion tipo,
            Long reporteId,
            String aulaCodigo,
            String titulo,
            String mensaje,
            LocalDateTime fechaRegistro) {
        this.usuario = usuario;
        this.tipo = tipo;
        this.reporteId = reporteId;
        this.aulaCodigo = aulaCodigo;
        this.titulo = titulo;
        this.mensaje = mensaje;
        this.fechaRegistro = fechaRegistro;
    }

    public Long getId() {
        return id;
    }

    public Usuario getUsuario() {
        return usuario;
    }

    public TipoNotificacion getTipo() {
        return tipo;
    }

    public Long getReporteId() {
        return reporteId;
    }

    public String getAulaCodigo() {
        return aulaCodigo;
    }

    public String getTitulo() {
        return titulo;
    }

    public String getMensaje() {
        return mensaje;
    }

    public LocalDateTime getFechaRegistro() {
        return fechaRegistro;
    }

    public LocalDateTime getFechaLectura() {
        return fechaLectura;
    }

    public void setFechaLectura(LocalDateTime fechaLectura) {
        this.fechaLectura = fechaLectura;
    }
}
