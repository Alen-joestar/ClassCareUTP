import { Routes } from '@angular/router';
import { AtencionListComponent } from './components/atencion-list/atencion-list.component';
import { AulaComponent } from './aula/aula.component';
import { LoginComponent } from './components/login/login.component';
import { SeguimientoAulasComponent } from './aula/seguimiento-aulas.component';
import { ReporteDetailComponent } from './components/reporte-detail/reporte-detail.component';
import { ReporteFormComponent } from './components/reporte-form/reporte-form.component';
import { ReporteListComponent } from './components/reporte-list/reporte-list.component';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent, title: 'Acceso Institucional | ClassCare Campus' },
  { path: 'reportes', component: ReporteListComponent, title: 'Reportes de Aulas | ClassCare Campus' },
  { path: 'reportes/nuevo', component: ReporteFormComponent, title: 'Nuevo Reporte | ClassCare Campus' },
  { path: 'reportes/:id/editar', component: ReporteFormComponent, title: 'Editar Reporte | ClassCare Campus' },
  { path: 'reportes/:id', component: ReporteDetailComponent, title: 'Detalle de Reporte | ClassCare Campus' },
  { path: 'atenciones', component: AtencionListComponent, title: 'Atenciones Técnicas | ClassCare Campus' },
  { path: 'aulas/seguimiento', component: SeguimientoAulasComponent, title: 'Seguimiento de Aulas | ClassCare Campus' },
  { path: 'aulas', component: AulaComponent, title: 'Catálogo de Aulas | ClassCare Campus' },
  { path: '**', redirectTo: 'reportes' }
];
