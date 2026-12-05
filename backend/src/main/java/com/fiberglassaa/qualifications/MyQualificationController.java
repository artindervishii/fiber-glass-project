package com.fiberglassaa.qualifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.qualifications.api.QualificationListResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Qualifications")
public class MyQualificationController {

    private final QualificationService qualifications;

    MyQualificationController(QualificationService qualifications) {
        this.qualifications = qualifications;
    }

    @GetMapping(ApiPaths.V1 + "/me/qualifications")
    @Operation(summary = "My qualifications",
            description = "Read-only. Expired first, then expiring soon, then valid; each by expiry date. The "
                    + "certificate opens with GET /documents/{documentId}/content.")
    public QualificationListResponse listMyQualifications() {
        return qualifications.mine();
    }
}
