package com.fiberglassaa.qualifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.qualifications.api.QualificationTypeRequest;
import com.fiberglassaa.qualifications.api.QualificationTypeResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/qualification-types")
@Tag(name = "Qualifications", description = "Qualifications and certificates with expiry. Reading follows "
        + "qualifications.read (self, team, all); qualifications.manage changes types and records.")
public class QualificationTypeController {

    private final QualificationTypeService types;

    QualificationTypeController(QualificationTypeService types) {
        this.types = types;
    }

    @GetMapping
    @Operation(summary = "List qualification types",
            description = "By name. Needs qualifications.read (team or all) or qualifications.manage.")
    public List<QualificationTypeResponse> listQualificationTypes(
            @RequestParam(defaultValue = "false") boolean includeInactive) {
        return types.list(includeInactive);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a qualification type",
            description = "qualifications.manage. CONFLICT when another type has the same name (ignoring case).")
    public QualificationTypeResponse createQualificationType(@Valid @RequestBody QualificationTypeRequest request) {
        return types.create(request);
    }

    @PutMapping("/{typeId}")
    @Operation(summary = "Update a qualification type",
            description = "qualifications.manage; version required. CONFLICT on an outdated version or a taken name.")
    public QualificationTypeResponse updateQualificationType(@PathVariable UUID typeId,
                                                             @Valid @RequestBody QualificationTypeRequest request) {
        return types.update(typeId, request);
    }

    @DeleteMapping("/{typeId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete an unused qualification type",
            description = "qualifications.manage. CONFLICT while records of the type exist (inUse): deactivate it instead.")
    public void deleteQualificationType(@PathVariable UUID typeId) {
        types.delete(typeId);
    }
}
