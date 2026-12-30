package com.guideme.ms1users.entity;

import jakarta.persistence.*;
import lombok.*;

/** Contenu du fichier d'un document, dans sa propre table : lister les documents ne charge jamais les fichiers. */
@Entity
@Table(name = "ms1_documents_fichiers")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class FichierDocument {

    @Id
    private Long idDocument;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_document")
    private DocumentProfessionnel document;

    /** Type reconnu sur le contenu : application/pdf, image/jpeg ou image/png. */
    @Column(nullable = false, length = 50)
    private String type;

    @Column(nullable = false, columnDefinition = "LONGBLOB")
    private byte[] contenu;
}
