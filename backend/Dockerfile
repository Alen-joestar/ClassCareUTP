# ==============================================================================
# Etapa 1: Compilación del artefacto Spring Boot 4 con Gradle y JDK 25
# ==============================================================================
FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace

COPY gradlew .
COPY gradle gradle
COPY build.gradle settings.gradle ./
RUN sed -i 's/\r$//' gradlew && chmod +x gradlew

COPY src src
RUN ./gradlew bootJar -x test --no-daemon

# ==============================================================================
# Etapa 2: Imagen ligera de ejecución con JRE 25
# ==============================================================================
FROM eclipse-temurin:25-jre AS runtime
WORKDIR /app

COPY --from=build /workspace/build/libs/*.jar app.jar

EXPOSE 8080

ENV DB_URL=jdbc:postgresql://postgres:5432/classcare_db
ENV DB_USERNAME=postgres
ENV DB_PASSWORD=postgres
ENV APP_CORS_ALLOWED_ORIGINS=http://localhost:4200,http://localhost:80,http://localhost

ENTRYPOINT ["java", "-jar", "app.jar"]
