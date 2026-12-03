package com.fiberglassaa.documents;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.documents.DocumentService.DocumentContent;
import com.fiberglassaa.documents.api.DocumentCategory;
import com.fiberglassaa.documents.api.DocumentResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Documents", description = "Uploads such as medical certificates. Stored outside any web root; every access is audited.")
public class DocumentController {

    private final DocumentService documents;

    public DocumentController(DocumentService documents) {
        this.documents = documents;
    }

    @PostMapping(path = "/me/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Upload a document",
            description = "JPEG, PNG, HEIC or PDF, at most 10 MB; category MEDICAL_CERTIFICATE or OTHER (the others "
                    + "are for HR). Errors: DOCUMENT_TOO_LARGE, DOCUMENT_TYPE_NOT_ALLOWED, VALIDATION_FAILED "
                    + "(category NOT_ALLOWED).")
    public DocumentResponse uploadMyDocument(@RequestPart("file") MultipartFile file,
                                             @RequestParam("category") DocumentCategory category) {
        return documents.upload(file, category);
    }

    @GetMapping("/documents/{documentId}/content")
    @Operation(summary = "Download a document",
            description = "Owner, or HR with documents.medical.read.* for medical certificates.",
            responses = @ApiResponse(responseCode = "200", description = "The file",
                    content = @Content(mediaType = "application/octet-stream", schema = @Schema(type = "string", format = "binary"))))
    public ResponseEntity<Resource> getDocumentContent(@PathVariable UUID documentId) {
        DocumentContent content = documents.content(documentId);
        DocumentResponse metadata = content.metadata();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(metadata.contentType()))
                .contentLength(metadata.sizeBytes())
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.PRAGMA, "no-cache")
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(metadata.fileName(), StandardCharsets.UTF_8).build().toString())
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .body(new FileSystemResource(content.file()));
    }
}
