import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AtencionBackendDTO } from '../models/atencion.model';
import { AuthService } from './auth.service';
import { AtencionService } from './atencion.service';
import { ReporteService } from './reporte.service';

describe('AtencionService', () => {
  let atencionService: AtencionService;
  let httpMock: HttpTestingController;

  const atencionBackend: AtencionBackendDTO = {
    id: 1,
    reporteId: 10,
    tecnicoEncargado: 'tecnico01',
    estado: 'EN_ATENCION',
    observaciones: 'Mantenimiento en curso.',
    fechaRegistro: '2026-11-10T09:00:00',
    fechaResolucion: null
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AtencionService,
        {
          provide: AuthService,
          useValue: {
            sesion: () => ({ username: 'tecnico01' }),
            asegurarTokenReal: () => of({ token: 'jwt-tecnico', username: 'tecnico01' })
          }
        },
        {
          provide: ReporteService,
          useValue: {
            obtenerPorId: () => undefined,
            cargarReportes: () => undefined,
            cargarAulasSugeridas: () => undefined
          }
        }
      ]
    });

    atencionService = TestBed.inject(AtencionService);
    httpMock = TestBed.inject(HttpTestingController);

    httpMock.expectOne('/api/atenciones').flush([atencionBackend]);
    const reportesIniciales = httpMock.match('/api/reportes');
    expect(reportesIniciales).toHaveLength(2);
    reportesIniciales.forEach(request => request.flush([]));
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('propaga el rechazo del servidor y no muestra una resolución local como exitosa', () => {
    let errorRecibido: unknown;

    atencionService.resolverAtencion(
      atencionBackend.id,
      'Se verificó la falla y se realizó el mantenimiento correctivo.',
      'Reemplazo de componente',
      'tecnico01'
    ).subscribe({
      error: error => errorRecibido = error
    });

    const request = httpMock.expectOne('/api/atenciones/1/estado');
    expect(request.request.body.nuevoEstado).toBe('RESUELTO');
    request.flush(
      { message: 'Transición inválida' },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(errorRecibido).toBeTruthy();
    expect(atencionService.atenciones()[0].estado).toBe('EN_ATENCION');
  });
});
