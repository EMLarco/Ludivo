package edu.eduquest.auth.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.eduquest.auth.v1.ValidateTokenRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
@AutoConfigureObservability // Spring Boot desactiva el registry Prometheus en tests sin esto
@AutoConfigureMockMvc
class HealthControllerTest {
    @Autowired MockMvc mvc;

    @Test
    void healthReturnsOk() throws Exception {
        mvc.perform(get("/health"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ok"));
    }

    @Test
    void metricsAreExposedForPrometheus() throws Exception {
        mvc.perform(get("/metrics")).andExpect(status().isOk());
    }

    @Test
    void generatedProtoStubsAreUsable() throws Exception {
        var req = ValidateTokenRequest.newBuilder().build();
        assertEquals(req, ValidateTokenRequest.parseFrom(req.toByteArray()));
    }
}
