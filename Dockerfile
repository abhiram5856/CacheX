# Multi-stage Dockerfile for CacheX FastAPI backend + Java 17 engine (Railway / Render)
FROM maven:3.9-eclipse-temurin-17 AS java-builder
WORKDIR /build/cachex-algorithms
COPY cachex-algorithms/pom.xml .
RUN mvn dependency:go-offline -B
COPY cachex-algorithms/src ./src
RUN mvn package -DskipTests -B

FROM eclipse-temurin:17-jre-jammy
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-pip \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY cachex-backend/requirements.txt ./cachex-backend/requirements.txt
RUN pip3 install --no-cache-dir -r ./cachex-backend/requirements.txt

COPY --from=java-builder /build/cachex-algorithms/target/cachex.jar ./cachex-algorithms/target/cachex.jar
COPY cachex-algorithms/results ./cachex-algorithms/results
COPY cachex-backend ./cachex-backend

ENV CACHEX_JAR_PATH=/app/cachex-algorithms/target/cachex.jar
ENV CACHEX_RESULTS_DIR=/app/cachex-algorithms/results
ENV CACHEX_JAVA_BIN=java

WORKDIR /app/cachex-backend
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
