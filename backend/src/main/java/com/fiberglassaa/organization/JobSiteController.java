package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.organization.api.AssignedJobSiteResponse;
import com.fiberglassaa.organization.api.CreateJobSiteRequest;
import com.fiberglassaa.organization.api.JobSiteResponse;
import com.fiberglassaa.organization.api.UpdateJobSiteRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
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
@RequestMapping(ApiPaths.V1)
@Tag(name = "Job sites", description = "Job sites of projects. Changes require projects.manage.")
public class JobSiteController {

    private final JobSiteService jobSites;

    public JobSiteController(JobSiteService jobSites) {
        this.jobSites = jobSites;
    }

    @GetMapping("/me/job-sites")
    @Operation(summary = "Job sites assigned to me today", description = "Used to pick the job site when starting work.")
    public List<AssignedJobSiteResponse> listMyJobSites() {
        return jobSites.listMine();
    }

    @GetMapping("/job-sites")
    @Operation(summary = "List job sites", description = "Sort: name, city.")
    public PageResponse<JobSiteResponse> listJobSites(@RequestParam(required = false) @Nullable UUID projectId,
                                                      @RequestParam(required = false) @Nullable Boolean active,
                                                      @ParameterObject Pageable pageable) {
        return jobSites.list(projectId, active, pageable);
    }

    @PostMapping("/job-sites")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a job site")
    public JobSiteResponse createJobSite(@Valid @RequestBody CreateJobSiteRequest request) {
        return jobSites.create(request);
    }

    @GetMapping("/job-sites/{jobSiteId}")
    @Operation(summary = "Get a job site")
    public JobSiteResponse getJobSite(@PathVariable UUID jobSiteId) {
        return jobSites.get(jobSiteId);
    }

    @PutMapping("/job-sites/{jobSiteId}")
    @Operation(summary = "Update a job site")
    public JobSiteResponse updateJobSite(@PathVariable UUID jobSiteId, @Valid @RequestBody UpdateJobSiteRequest request) {
        return jobSites.update(jobSiteId, request);
    }
}
