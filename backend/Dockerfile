FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q -B dependency:go-offline
COPY src src
RUN ./mvnw -q -B -DskipTests package

FROM eclipse-temurin:25-jre
COPY --from=build /app/target/backend-1.0.0.jar /app.jar
USER 1000
ENTRYPOINT ["java", "-jar", "/app.jar"]
