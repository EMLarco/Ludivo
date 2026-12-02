package edu.eduquest.auth.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AuthControllerTest {
    @Autowired MockMvc mvc;

    private String postJson(String path, String json, int expected) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json))
            .andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
    }

    @Test
    void registerLoginMeRefreshLogout() throws Exception {
        var reg = postJson("/api/auth/register",
            "{\"email\":\"Profe@Test.dev\",\"password\":\"secreto123\",\"fullName\":\"Profe\",\"role\":\"TEACHER\"}", 201);
        String access = JsonPath.read(reg, "$.accessToken");
        String refresh = JsonPath.read(reg, "$.refreshToken");

        postJson("/api/auth/register", "{\"email\":\"profe@test.dev\",\"password\":\"secreto123\",\"fullName\":\"X\"}", 409);
        postJson("/api/auth/login", "{\"email\":\"profe@test.dev\",\"password\":\"incorrecta\"}", 401);
        postJson("/api/auth/login", "{\"email\":\"profe@test.dev\",\"password\":\"secreto123\"}", 200);

        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + access))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("profe@test.dev"))
            .andExpect(jsonPath("$.role").value("TEACHER"));
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        // un refresh token no sirve como access token (otra clave)
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + refresh)).andExpect(status().isUnauthorized());

        var rotated = postJson("/api/auth/refresh", "{\"refreshToken\":\"" + refresh + "\"}", 200);
        String refresh2 = JsonPath.read(rotated, "$.refreshToken");
        postJson("/api/auth/refresh", "{\"refreshToken\":\"" + refresh + "\"}", 401); // reuso del revocado

        postJson("/api/auth/logout", "{\"refreshToken\":\"" + refresh2 + "\"}", 204);
        postJson("/api/auth/refresh", "{\"refreshToken\":\"" + refresh2 + "\"}", 401);
    }

    @Test
    void guestGetsGuestScopedToken() throws Exception {
        var res = postJson("/api/auth/guest", "{\"displayName\":\"AnaPro\"}", 201);
        String token = JsonPath.read(res, "$.guestToken");
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.role").value("GUEST"))
            .andExpect(jsonPath("$.fullName").value("AnaPro"));
        postJson("/api/auth/guest", "{\"displayName\":\"A\"}", 400);
    }

    @Test
    void rejectsInvalidInput() throws Exception {
        postJson("/api/auth/register", "{\"email\":\"no-es-email\",\"password\":\"secreto123\",\"fullName\":\"X\"}", 400);
        postJson("/api/auth/register", "{\"email\":\"a@b.dev\",\"password\":\"corta\",\"fullName\":\"X\"}", 400);
        postJson("/api/auth/refresh", "{\"refreshToken\":\"basura\"}", 401);
    }
}
