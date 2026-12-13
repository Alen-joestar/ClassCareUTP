import { Component, DOCUMENT, HostListener, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './services/auth.service';
import { NotificationCenterComponent } from './components/notification-center/notification-center.component';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    NotificationCenterComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly document = inject(DOCUMENT);
  protected readonly authService = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly title = signal('ClassCare Campus');
  protected readonly isDarkMode = signal(false);
  protected readonly mostrarPanelJwt = this.authService.panelVisible;

  constructor() {
    const savedMode = typeof localStorage !== 'undefined' ? localStorage.getItem('classcare-theme') : null;
    const prefersDark =
      !savedMode &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (savedMode === 'dark' || prefersDark) {
      this.isDarkMode.set(true);
      this.document.body.setAttribute('data-mode', 'dark');
    } else {
      this.document.body.setAttribute('data-mode', 'light');
    }
  }

  togglePanelJwt(): void {
    this.authService.togglePanel();
  }

  cerrarPanelJwt(): void {
    this.authService.cerrarPanel();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.mostrarPanelJwt()) {
      this.cerrarPanelJwt();
    }
  }

  cerrarSesionJwt(): void {
    this.authService.logout();
    this.authService.cerrarPanel();
    this.snackBar.open(
      'Has cerrado sesión correctamente.',
      'Cerrar',
      { duration: 3000, horizontalPosition: 'end', verticalPosition: 'bottom' }
    );
  }

  toggleDarkMode(): void {
    const nextDark = !this.isDarkMode();
    this.isDarkMode.set(nextDark);
    const mode = nextDark ? 'dark' : 'light';
    this.document.body.setAttribute('data-mode', mode);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('classcare-theme', mode);
    }
  }
}
