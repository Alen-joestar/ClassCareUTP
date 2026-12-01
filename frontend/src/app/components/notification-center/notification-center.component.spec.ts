import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of } from 'rxjs';
import { AulaService } from '../../aula/aula.service';
import { AuthService } from '../../services/auth.service';
import { NotificacionService } from '../../services/notificacion.service';
import { NotificationCenterComponent } from './notification-center.component';

describe('NotificationCenterComponent', () => {
  let fixture: ComponentFixture<NotificationCenterComponent>;
  let cargarNotificaciones: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    cargarNotificaciones = vi.fn().mockReturnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [NotificationCenterComponent],
      providers: [
        provideRouter([]),
        { provide: AulaService, useValue: { listar: vi.fn().mockResolvedValue([]) } },
        { provide: AuthService, useValue: { autenticado: () => true } },
        {
          provide: NotificacionService,
          useValue: {
            notificaciones: signal([]),
            noLeidas: signal(2),
            aulasSeguidas: signal([]),
            cargar: cargarNotificaciones,
            escuchar: vi.fn().mockReturnValue(NEVER),
            cargarAulasSeguidas: vi.fn().mockReturnValue(of([])),
            guardarAulasSeguidas: vi.fn().mockReturnValue(of([])),
            marcarLeida: vi.fn().mockReturnValue(of({})),
            marcarTodasLeidas: vi.fn().mockReturnValue(of(undefined))
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationCenterComponent);
    fixture.detectChanges();
  });

  it('loads the unread count and opens the notification panel from the bell', () => {
    expect(cargarNotificaciones).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.notification-badge')?.textContent).toBe('2');

    (fixture.nativeElement.querySelector('.notification-bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Notificaciones');
    expect(fixture.nativeElement.textContent).toContain('Aulas seguidas');
  });

  it('filters followed-room choices by code or location', () => {
    fixture.componentInstance.aulas.set([
      { id: 1, codigo: 'A-101', ubicacion: 'Pabellón norte', capacidad: 20, estado: 'Disponible' },
      { id: 2, codigo: 'B-204', ubicacion: 'Pabellón sur', capacidad: 30, estado: 'Disponible' }
    ]);
    fixture.componentInstance.abierto.set(true);
    fixture.componentInstance.panel.set('aulas');
    fixture.componentInstance.buscarAulas({ target: { value: 'norte' } } as unknown as Event);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.subscription-item')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('A-101');
    expect(fixture.nativeElement.textContent).not.toContain('B-204');
  });
});
