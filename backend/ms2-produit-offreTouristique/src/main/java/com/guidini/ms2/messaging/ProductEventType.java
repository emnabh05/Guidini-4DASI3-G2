package com.guidini.ms2.messaging;

/** Les six evenements metier de MS2 qui declenchent une notification dans MS7. */
public enum ProductEventType {
    PRODUCT_SUBMITTED,
    PRODUCT_PUBLISHED,
    PRODUCT_REFUSED,
    OFFER_SUBMITTED,
    OFFER_PUBLISHED,
    OFFER_REFUSED
}
