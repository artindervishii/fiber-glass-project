package com.fiberglassaa.common.api;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * Validates client-supplied sorting against an allow-list so an unknown property becomes a 400
 * instead of a query error. Use in services before passing a {@link Pageable} to a repository.
 */
public final class Pagination {

    private Pagination() {
    }

    public static Pageable restrictSort(Pageable pageable, Set<String> allowedProperties, Sort defaultSort) {
        if (pageable.getSort().isUnsorted()) {
            return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), defaultSort);
        }
        for (Sort.Order order : pageable.getSort()) {
            if (!allowedProperties.contains(order.getProperty())) {
                throw ApiException.invalidField("sort", FieldErrorCode.NOT_ALLOWED);
            }
        }
        return pageable;
    }
}
