package com.guideme.ms6posts.messaging;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface EvenementOutboxRepository extends JpaRepository<EvenementOutbox, Long> {

    /** Les plus anciens d'abord : l'ordre d'envoi respecte l'ordre des commentaires. */
    List<EvenementOutbox> findTop50ByOrderByIdAsc();
}
