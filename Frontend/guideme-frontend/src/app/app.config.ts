import { registerLocaleData } from '@angular/common';
import fr from '@angular/common/locales/fr';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './ms1-users/auth.interceptor';
import { Session } from './ms1-users/session';
import { CatalogueReuseStrategy } from './ms2-produit-offreTouristique/admin/catalogue.routes';

/** Données françaises des dates (`date:'…':'':'fr'`) : sans elles, Angular lève une erreur et la page reste incomplète. */
registerLocaleData(fr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => inject(Session).initialiser()),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'top' })),
    { provide: RouteReuseStrategy, useClass: CatalogueReuseStrategy },
  ],
};
