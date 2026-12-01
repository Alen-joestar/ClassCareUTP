import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { AuthService } from './auth.service';
import { NotificacionService } from './notificacion.service';

describe('NotificacionService SSE', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event:notificacion\ndata:{"id":7}\n\n'));
        controller.close();
      }
    });
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, body } as Response);
    vi.stubGlobal('fetch', fetchMock);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        NotificacionService,
        {
          provide: AuthService,
          useValue: {
            asegurarTokenReal: () => of({ token: 'demo-access-token' })
          }
        }
      ]
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('authenticates the SSE stream and emits a notification event', async () => {
    const service = TestBed.inject(NotificacionService);

    await expect(firstValueFrom(service.escuchar())).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notificaciones/stream',
      expect.objectContaining({
        headers: {
          Accept: 'text/event-stream',
          Authorization: 'Bearer demo-access-token'
        },
        cache: 'no-store'
      })
    );
  });
});
