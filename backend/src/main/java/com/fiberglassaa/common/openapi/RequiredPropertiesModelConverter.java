package com.fiberglassaa.common.openapi;

import io.swagger.v3.core.converter.AnnotatedType;
import io.swagger.v3.core.converter.ModelConverter;
import io.swagger.v3.core.converter.ModelConverterContext;
import io.swagger.v3.core.util.Json;
import io.swagger.v3.oas.models.media.Schema;
import java.lang.reflect.RecordComponent;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Marks every component of our DTO records as required unless it is annotated
 * {@link Nullable @Nullable}. Responses omit absent values, so "not required" in the schema means
 * "may be absent" and the generated TypeScript type gets {@code field?: T}.
 */
@Component
public class RequiredPropertiesModelConverter implements ModelConverter {

    private static final String ROOT_PACKAGE = "com.fiberglassaa.";

    @Override
    public Schema resolve(AnnotatedType type, ModelConverterContext context, Iterator<ModelConverter> chain) {
        if (!chain.hasNext()) {
            return null;
        }
        Schema resolved = chain.next().resolve(type, context, chain);
        Class<?> raw = Json.mapper().constructType(type.getType()).getRawClass();
        if (resolved == null || raw == null || !raw.isRecord() || !raw.getName().startsWith(ROOT_PACKAGE)) {
            return resolved;
        }
        Schema target = resolved;
        if (resolved.get$ref() != null) {
            String name = resolved.get$ref().substring(resolved.get$ref().lastIndexOf('/') + 1);
            Map<String, Schema> defined = context.getDefinedModels();
            target = defined.get(name);
        }
        if (target != null) {
            markRequired(target, raw);
        }
        return resolved;
    }

    /** Sets {@code required} on the schema of a record: every component not annotated @Nullable. */
    static void markRequired(Schema<?> target, Class<?> recordType) {
        if (target.getProperties() == null) {
            return;
        }
        List<String> required = new ArrayList<>();
        for (RecordComponent component : recordType.getRecordComponents()) {
            boolean nullable = component.getAnnotatedType().isAnnotationPresent(Nullable.class);
            if (!nullable && target.getProperties().containsKey(component.getName())) {
                required.add(component.getName());
            }
        }
        target.setRequired(required.isEmpty() ? null : required);
    }
}
