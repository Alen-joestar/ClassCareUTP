package com.utp.herDesarrollo.notificaciones.model;

import com.utp.herDesarrollo.aulas.model.Aula;
import com.utp.herDesarrollo.security.model.Usuario;
import jakarta.persistence.*;

@Entity
@Table(
        name = "suscripciones_aula",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_suscripcion_usuario_aula",
                columnNames = {"usuario_id", "aula_id"}
        )
)
public class SuscripcionAula {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "aula_id", nullable = false)
    private Aula aula;

    protected SuscripcionAula() {
    }

    public SuscripcionAula(Usuario usuario, Aula aula) {
        this.usuario = usuario;
        this.aula = aula;
    }

    public Long getId() {
        return id;
    }

    public Usuario getUsuario() {
        return usuario;
    }

    public Aula getAula() {
        return aula;
    }
}
