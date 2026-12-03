package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.AuthTestClient.Tokens;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.assertj.core.api.InstanceOfAssertFactories;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** The company's register entry, address and logo in the settings; the logo is an image any dashboard user loads. */
@IntegrationTest
class CompanyProfileTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    AuthTestClient auth;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void restore() {
        // The settings row and the logo are shared by every test.
        jdbc.update("delete from company_logo");
        jdbc.update("""
                update company_settings set commercial_register = null, address_street = null,
                address_postcode = null, address_country = null""");
    }

    @Test
    void registerAndAddressAreKeptWhenAbsentAndClearedWhenEmpty() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        Map<String, Object> settings = settings(admin);
        settings.putAll(Map.of("commercialRegister", "HRB 12345, Amtsgericht Leipzig",
                "addressStreet", "Am Glasfaserring 4", "addressPostcode", "04109", "addressCountry", "DE"));
        Map<String, Object> saved = read(save(admin, settings).andExpect(status().isOk())
                .andExpect(jsonPath("$.commercialRegister").value("HRB 12345, Amtsgericht Leipzig"))
                .andExpect(jsonPath("$.addressStreet").value("Am Glasfaserring 4"))
                .andExpect(jsonPath("$.addressPostcode").value("04109"))
                .andExpect(jsonPath("$.addressCountry").value("DE")));

        // A client that does not know the fields yet leaves them alone.
        for (String field : new String[] {"commercialRegister", "addressStreet", "addressPostcode", "addressCountry"}) {
            saved.remove(field);
        }
        saved = read(save(admin, saved).andExpect(status().isOk())
                .andExpect(jsonPath("$.addressStreet").value("Am Glasfaserring 4")));

        saved.putAll(Map.of("commercialRegister", "", "addressCountry", ""));
        save(admin, saved).andExpect(status().isOk())
                .andExpect(jsonPath("$.commercialRegister").doesNotExist())
                .andExpect(jsonPath("$.addressCountry").doesNotExist())
                .andExpect(jsonPath("$.addressPostcode").value("04109"));

        saved.put("addressCountry", "Germany");
        save(admin, saved).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("addressCountry"));
    }

    @Test
    void anAdminUploadsReplacesAndRemovesTheLogo() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        byte[] png = LogoImagesTest.image("png", 600, 300);

        upload(admin, png).andExpect(status().isOk())
                .andExpect(jsonPath("$.contentType").value("image/png"))
                .andExpect(jsonPath("$.width").value(600))
                .andExpect(jsonPath("$.height").value(300))
                .andExpect(jsonPath("$.sizeBytes").value(png.length));
        assertThat(settings(admin)).extracting("logo").asInstanceOf(InstanceOfAssertFactories.MAP)
                .containsEntry("width", 600);

        byte[] loaded = call(get("/api/v1/company-settings/logo"), admin).andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "image/png"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(loaded).isEqualTo(png);
        String etag = call(get("/api/v1/company-settings/logo"), admin).andReturn().getResponse()
                .getHeader(HttpHeaders.ETAG);
        call(get("/api/v1/company-settings/logo").header(HttpHeaders.IF_NONE_MATCH, etag), admin)
                .andExpect(status().isNotModified());

        byte[] jpeg = LogoImagesTest.image("jpeg", 400, 400);
        upload(admin, jpeg).andExpect(status().isOk()).andExpect(jsonPath("$.contentType").value("image/jpeg"));
        call(get("/api/v1/company-settings/logo").header(HttpHeaders.IF_NONE_MATCH, etag), admin)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "image/jpeg"));

        call(delete("/api/v1/company-settings/logo"), admin).andExpect(status().isNoContent());
        call(get("/api/v1/company-settings/logo"), admin).andExpect(status().isNotFound());
        assertThat(settings(admin)).doesNotContainKey("logo");
        call(delete("/api/v1/company-settings/logo"), admin).andExpect(status().isNoContent());
    }

    @Test
    void onlySettingsManagersChangeTheLogoWhileAnyDashboardUserLoadsIt() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        Tokens employee = auth.dashboardLogin(data.account("EMPLOYEE").email(), TestData.PASSWORD);
        byte[] png = LogoImagesTest.image("png", 300, 300);

        upload(hr, png).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        upload(admin, png).andExpect(status().isOk());
        call(delete("/api/v1/company-settings/logo"), hr).andExpect(status().isForbidden());

        assertThat(call(get("/api/v1/company-settings/logo"), employee).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray()).isEqualTo(png);
        mvc.perform(get("/api/v1/company-settings/logo")).andExpect(status().isUnauthorized());
    }

    @Test
    void aRefusedUploadKeepsTheCurrentLogo() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        byte[] png = LogoImagesTest.image("png", 300, 300);
        upload(admin, png).andExpect(status().isOk());

        upload(admin, LogoImagesTest.image("png", 100, 100)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_SMALL"));
        upload(admin, "<svg xmlns=\"http://www.w3.org/2000/svg\"/>".getBytes(StandardCharsets.UTF_8))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("DOCUMENT_TYPE_NOT_ALLOWED"));

        assertThat(call(get("/api/v1/company-settings/logo"), admin).andReturn().getResponse()
                .getContentAsByteArray()).isEqualTo(png);
    }

    private ResultActions upload(Tokens tokens, byte[] content) throws Exception {
        return call(multipart(HttpMethod.PUT, "/api/v1/company-settings/logo")
                .file(new MockMultipartFile("file", "logo", MediaType.APPLICATION_OCTET_STREAM_VALUE, content)),
                tokens);
    }

    private Map<String, Object> settings(Tokens tokens) throws Exception {
        return read(call(get("/api/v1/company-settings"), tokens).andExpect(status().isOk()));
    }

    private ResultActions save(Tokens tokens, Map<String, Object> settings) throws Exception {
        settings.remove("updatedAt");
        settings.remove("logo");
        return call(put("/api/v1/company-settings").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(settings)), tokens);
    }

    private ResultActions call(AbstractMockHttpServletRequestBuilder<?> request, Tokens tokens) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, tokens.bearer()));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> read(ResultActions result) throws Exception {
        return json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class);
    }
}
