import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AulaDisponible, Prioridad, Reporte, TipoProblema } from '../../models/reporte.model';
import { AuthService } from '../../services/auth.service';
import { ReporteService } from '../../services/reporte.service';

/**
 * Validador Nivel 1: Acepta automáticamente cualquier aula registrada en el catálogo de Aulas
 * o un código de ambiente limpio de 2 a 30 caracteres (letras, números, guiones o espacios).
 */
function codigoAulaCampusValidator(obtenerAulas: () => AulaDisponible[]): ValidatorFn {
  const regexFlexible = /^[A-Za-zÁÉÍÓÚáéíóúÑñ0-9][A-Za-zÁÉÍÓÚáéíóúÑñ0-9\s-]{1,29}$/;
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '').trim();
    if (!raw) {
      return null;
    }
    const normalizado = raw.toUpperCase();
    const existeEnCatalogo = obtenerAulas().some(
      aula => aula.codigo.trim().toUpperCase() === normalizado
    );
    if (existeEnCatalogo) {
      return null;
    }
    return regexFlexible.test(raw) ? null : { formatoAulaCampus: true };
  };
}

/**
 * Validador Nivel 1: Evita bypass por espacios en blanco y exige al menos
 * 10 caracteres reales, mínimo 2 palabras con letras y sin caracteres repetidos sin sentido.
 */
function diagnosticoRealValidator(): ValidatorFn {
  const minDosPalabrasConLetras = /[A-Za-zÁÉÍÓÚáéíóúÑñ]{2,}\s+[A-Za-zÁÉÍÓÚáéíóúÑñ]{2,}/;
  const caracteresRepetidos = /(.)\1{5,}/;

  return (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '');
    const trimmed = raw.trim();

    if (!raw) {
      return null;
    }
    if (trimmed.length === 0) {
      return { soloEspacios: true };
    }
    if (trimmed.length < 10) {
      return { minlengthReal: { requiredLength: 10, actualLength: trimmed.length } };
    }
    if (!minDosPalabrasConLetras.test(trimmed) || caracteresRepetidos.test(trimmed)) {
      return { diagnosticoIncoherente: true };
    }
    return null;
  };
}

@Component({
  selector: 'app-reporte-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatIconModule,
    MatSnackBarModule
  ],
  templateUrl: './reporte-form.component.html',
  styleUrl: './reporte-form.component.scss'
})
export class ReporteFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly reporteService = inject(ReporteService);
  protected readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  readonly reporteEditandoId = signal<number | null>(null);
  readonly modoEdicion = computed(() => this.reporteEditandoId() !== null);

  // Evidencia fotográfica opcional comprimida en cliente (Data URL Base64)
  readonly evidenciaImagen = signal<string | null>(null);
  readonly nombreArchivoImagen = signal<string | null>(null);
  readonly procesandoImagen = signal<boolean>(false);

  // Aulas sugeridas sincronizadas con GET /api/aulas desde ReporteService
  readonly aulasSugeridas = this.reporteService.aulasSugeridas;

  readonly categorias: { valor: TipoProblema; label: string; icono: string }[] = [
    { valor: 'TECNOLOGICO', label: 'Tecnológico', icono: 'videocam_off' },
    { valor: 'ELECTRICO', label: 'Eléctrico', icono: 'bolt' },
    { valor: 'MOBILIARIO', label: 'Mobiliario', icono: 'chair' },
    { valor: 'INFRAESTRUCTURA', label: 'Infraestructura', icono: 'ac_unit' },
    { valor: 'OTRO', label: 'Otro', icono: 'build' }
  ];

  readonly prioridades: { valor: Prioridad; label: string; impacto: string }[] = [
    { valor: 'ALTA', label: 'Prioridad Alta', impacto: 'Inhabilita uso en clase' },
    { valor: 'MEDIA', label: 'Prioridad Media', impacto: 'Aula operativa con obs.' },
    { valor: 'BAJA', label: 'Prioridad Baja', impacto: 'Mantenimiento preventivo' }
  ];

  // Formulario Reactivo con Validaciones Nivel 1 y Nivel 2
  readonly reporteForm = this.fb.nonNullable.group(
    {
      aulaId: [
        '',
        [
          Validators.required,
          Validators.maxLength(30),
          codigoAulaCampusValidator(() => this.aulasSugeridas())
        ]
      ],
      aulaUbicacion: [
        'Se asigna automáticamente según el código de aula',
        [Validators.required]
      ],
      tipoProblema: ['TECNOLOGICO' as TipoProblema, [Validators.required]],
      prioridad: ['ALTA' as Prioridad, [Validators.required]],
      descripcion: [
        '',
        [
          Validators.required,
          Validators.maxLength(255),
          diagnosticoRealValidator()
        ]
      ]
    },
    {
      validators: [this.reporteDuplicadoValidator()]
    }
  );

  constructor() {
    this.reporteService.cargarAulasSugeridas();

    // Sincronizar ubicación y validez del código cuando llegue el catálogo actualizado de /api/aulas
    effect(() => {
      this.aulasSugeridas();
      const codigoActual = this.f.aulaId.value;
      if (codigoActual && codigoActual.trim()) {
        this.f.aulaUbicacion.setValue(this.deducirUbicacionDesdeCodigo(codigoActual), {
          emitEvent: false
        });
        this.f.aulaId.updateValueAndValidity({ emitEvent: false });
      }
    });

    // Nivel 2: Autocompletado automático de Pabellón y Piso según el código del aula
    this.f.aulaId.valueChanges.subscribe(valor => {
      const ubicacionCalculada = this.deducirUbicacionDesdeCodigo(valor);
      this.f.aulaUbicacion.setValue(ubicacionCalculada, { emitEvent: false });
    });

    // Detectar si viene parámetro ?aula=A-101 desde el módulo de Aulas
    this.route.queryParamMap.subscribe(queryParams => {
      const aulaPreseleccionada = queryParams.get('aula');
      if (aulaPreseleccionada && !this.modoEdicion()) {
        const codigoNormalizado = aulaPreseleccionada.trim().toUpperCase();
        this.f.aulaId.setValue(codigoNormalizado);
        this.f.aulaId.markAsDirty();
        this.f.aulaId.markAsTouched();
      }
    });

    // Detectar si estamos en ruta /reportes/:id/editar (Modo Edición CRUD)
    this.route.paramMap.subscribe(params => {
      const rawId = params.get('id');
      const numericId = rawId ? Number(rawId) : null;
      this.reporteEditandoId.set(numericId);

      if (numericId !== null && !Number.isNaN(numericId)) {
        const local = this.reporteService.obtenerPorId(numericId);
        if (local) {
          this.precargarFormulario(local);
        }
        this.reporteService.sincronizarPorId(numericId).subscribe(remoto => {
          if (remoto) {
            this.precargarFormulario(remoto);
          }
        });
      }
    });
  }

  get f() {
    return this.reporteForm.controls;
  }

  private precargarFormulario(reporte: Reporte): void {
    if (reporte.estado === 'RESUELTO') {
      this.snackBar.open(
        `El Reporte #${this.formatCount(reporte.id)} ya se encuentra resuelto y cerrado; no admite ediciones.`,
        'Cerrar',
        { duration: 4500, horizontalPosition: 'end', verticalPosition: 'bottom' }
      );
      this.router.navigate(['/reportes', reporte.id]);
      return;
    }

    this.reporteForm.patchValue({
      aulaId: reporte.aulaId,
      aulaUbicacion: reporte.aulaUbicacion || this.deducirUbicacionDesdeCodigo(reporte.aulaId),
      tipoProblema: reporte.tipoProblema,
      prioridad: reporte.prioridad,
      descripcion: reporte.descripcion
    });
    this.evidenciaImagen.set(reporte.evidenciaImagen ?? null);
    this.nombreArchivoImagen.set(reporte.evidenciaImagen ? 'Evidencia adjunta del expediente' : null);
    this.reporteForm.updateValueAndValidity();
  }

  /**
   * Validador Nivel 2 (a nivel de FormGroup):
   * Impide registrar un reporte si ya existe uno PENDIENTE o EN_ATENCION
   * para la misma aula y la misma categoría técnica (excluyendo el ID propio en modo edición).
   */
  private reporteDuplicadoValidator(): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const aulaId = group.get('aulaId')?.value ?? '';
      const tipo = group.get('tipoProblema')?.value as TipoProblema;
      if (!aulaId || !tipo) {
        return null;
      }

      const duplicado = this.reporteService.buscarDuplicadoActivo(
        aulaId,
        tipo,
        this.reporteEditandoId()
      );
      if (duplicado) {
        return {
          reporteDuplicado: {
            id: duplicado.id,
            aulaId: duplicado.aulaId,
            estado: duplicado.estado
          }
        };
      }
      return null;
    };
  }

  deducirUbicacionDesdeCodigo(codigoRaw: string): string {
    const limpio = codigoRaw.trim().toUpperCase();
    const aulaRegistrada = this.aulasSugeridas().find(a => a.codigo.toUpperCase() === limpio);
    if (aulaRegistrada?.ubicacion) {
      return aulaRegistrada.ubicacion;
    }

    const match = limpio.match(/^([A-E]|LAB)-([1-9])\d{2}$/);
    if (!match) {
      return limpio.length >= 2
        ? 'Campus UTP • Ambiente registrado'
        : 'Se asigna automáticamente según el código de aula';
    }
    const prefijo = match[1];
    const piso = match[2];
    const pabellon = prefijo === 'LAB' ? 'Pabellón C (Laboratorios)' : `Pabellón ${prefijo}`;
    return `${pabellon} • Piso ${piso}`;
  }

  seleccionarAulaRapida(aula: AulaDisponible): void {
    if (this.modoEdicion()) {
      return;
    }
    this.f.aulaId.setValue(aula.codigo);
    this.f.aulaId.markAsDirty();
    this.f.aulaId.markAsTouched();
  }

  seleccionarCategoria(tipo: TipoProblema): void {
    this.f.tipoProblema.setValue(tipo);
    this.f.tipoProblema.markAsDirty();
  }

  seleccionarPrioridad(prioridad: Prioridad): void {
    this.f.prioridad.setValue(prioridad);
    this.f.prioridad.markAsDirty();
  }

  limpiarFormulario(): void {
    const idEdicion = this.reporteEditandoId();
    if (idEdicion !== null) {
      const original = this.reporteService.obtenerPorId(idEdicion);
      if (original) {
        this.precargarFormulario(original);
        return;
      }
    }

    this.reporteForm.reset({
      aulaId: '',
      aulaUbicacion: 'Ingresa un código válido (ej. A-101, LAB-302)',
      tipoProblema: 'TECNOLOGICO',
      prioridad: 'ALTA',
      descripcion: ''
    });
    this.evidenciaImagen.set(null);
    this.nombreArchivoImagen.set(null);
  }

  onImagenSeleccionada(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const archivo = input?.files?.[0];
    if (!archivo) {
      return;
    }

    if (!archivo.type.startsWith('image/')) {
      this.snackBar.open('Selecciona un archivo de imagen válido (.jpg, .png o .webp).', 'Cerrar', {
        duration: 3500,
        horizontalPosition: 'end',
        verticalPosition: 'bottom'
      });
      return;
    }

    this.procesandoImagen.set(true);
    this.nombreArchivoImagen.set(archivo.name);

    const reader = new FileReader();
    reader.onload = () => {
      const resultado = reader.result as string;
      this.comprimirImagenEnCanvas(resultado, dataUrl => {
        this.evidenciaImagen.set(dataUrl);
        this.procesandoImagen.set(false);
      });
    };
    reader.onerror = () => {
      this.procesandoImagen.set(false);
      this.snackBar.open('No se pudo procesar la imagen seleccionada.', 'Cerrar', {
        duration: 3500
      });
    };
    reader.readAsDataURL(archivo);
  }

  quitarEvidenciaImagen(): void {
    this.evidenciaImagen.set(null);
    this.nombreArchivoImagen.set(null);
  }

  private comprimirImagenEnCanvas(srcDataUrl: string, callback: (comprimida: string) => void): void {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      callback(srcDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const maxAncho = 840;
      const maxAlto = 640;
      let ancho = img.width;
      let alto = img.height;

      if (ancho > maxAncho || alto > maxAlto) {
        const escala = Math.min(maxAncho / ancho, maxAlto / alto);
        ancho = Math.round(ancho * escala);
        alto = Math.round(alto * escala);
      }

      const canvas = document.createElement('canvas');
      canvas.width = ancho;
      canvas.height = alto;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        callback(srcDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, ancho, alto);
      callback(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => callback(srcDataUrl);
    img.src = srcDataUrl;
  }

  onSubmit(): void {
    if (this.reporteForm.invalid) {
      this.reporteForm.markAllAsTouched();
      return;
    }

    const idEdicion = this.reporteEditandoId();

    // Modo Edición: PUT /api/reportes/{id} (protegido por JWT TECNICO o ADMIN)
    if (idEdicion !== null) {
      if (!this.authService.puedeActualizarReportes()) {
        this.snackBar
          .open(
            'Esta operación requiere una cuenta de Soporte Técnico o Administrador.',
            'Iniciar sesión',
            { duration: 5000, horizontalPosition: 'end', verticalPosition: 'bottom' }
          )
          .onAction()
          .subscribe(() => {
            this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
          });
        return;
      }

      const raw = this.reporteForm.getRawValue();
      this.reporteService
        .actualizarDetallesReporte(idEdicion, {
          tipoProblema: raw.tipoProblema,
          prioridad: raw.prioridad,
          descripcion: raw.descripcion,
          evidenciaImagen: this.evidenciaImagen()
        })
        .subscribe({
          next: actualizado => {
            this.snackBar.open(
              `Reporte #${this.formatCount(actualizado.id)} (${actualizado.aulaId}) actualizado correctamente`,
              'Cerrar',
              { duration: 3500, horizontalPosition: 'end', verticalPosition: 'bottom' }
            );
            this.router.navigate(['/reportes', actualizado.id]);
          },
          error: (err: HttpErrorResponse) => {
            const msg =
              err?.error?.message ||
              `Error (${err.status}) al guardar los cambios del reporte.`;
            this.snackBar.open(msg, 'Cerrar', {
              duration: 4500,
              horizontalPosition: 'end',
              verticalPosition: 'bottom'
            });
          }
        });
      return;
    }

    // Modo Creación: POST /api/reportes
    this.reporteService
      .crearReporte({
        ...this.reporteForm.getRawValue(),
        evidenciaImagen: this.evidenciaImagen()
      })
      .subscribe({
      next: creado => {
        const numOrden = String(creado.id).padStart(2, '0');
        this.snackBar
          .open(
            `Reporte #${numOrden} (${creado.aulaId}) registrado exitosamente`,
            'Ver detalle',
            { duration: 4000, horizontalPosition: 'end', verticalPosition: 'bottom' }
          )
          .onAction()
          .subscribe(() => {
            this.router.navigate(['/reportes', creado.id]);
          });

        this.router.navigate(['/reportes']);
      },
      error: (err: HttpErrorResponse) => {
        const mensajeBackend =
          err?.error?.message ||
          `No se pudo registrar el reporte (${err.status}): Verifica que el aula exista en el sistema.`;
        this.snackBar.open(mensajeBackend, 'Cerrar', {
          duration: 5000,
          horizontalPosition: 'end',
          verticalPosition: 'bottom'
        });
      }
    });
  }

  getCaracteresReales(): number {
    return this.f.descripcion.value.trim().length;
  }

  formatCount(count: number): string {
    return String(count).padStart(2, '0');
  }

  getCategoriaActual() {
    const actual = this.f.tipoProblema.value;
    return this.categorias.find(c => c.valor === actual) ?? this.categorias[0];
  }

  getPrioridadActual() {
    const actual = this.f.prioridad.value;
    return this.prioridades.find(p => p.valor === actual) ?? this.prioridades[0];
  }
}
