# ==============================================================================
# Etapa 1: Construcción de la SPA Angular 22 (Modo Producción)
# ==============================================================================
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build -- --configuration=production

# ==============================================================================
# Etapa 2: Servidor Web Nginx con soporte de rutas SPA y Proxy Inverso /api
# ==============================================================================
FROM nginx:1.27-alpine AS runtime

ENV PORT=80
ENV BACKEND_URL=http://backend:8080

COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
