package edu.eduquest.auth.grpc;

import io.grpc.Server;
import io.grpc.ServerBuilder;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

/** Servidor gRPC en GRPC_PORT (50051), con el ciclo de vida de Spring. El agente OTel lo instrumenta. */
@Component
public class GrpcServer implements SmartLifecycle {
    private final Server server;
    private volatile boolean running;

    public GrpcServer(@Value("${GRPC_PORT:50051}") int port, AuthGrpcService service) {
        this.server = ServerBuilder.forPort(port).addService(service).build();
    }

    public int getPort() { return server.getPort(); }

    @Override
    public void start() {
        try {
            server.start();
            running = true;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public void stop() {
        running = false;
        server.shutdown();
        try {
            server.awaitTermination(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    @Override
    public boolean isRunning() { return running; }
}
