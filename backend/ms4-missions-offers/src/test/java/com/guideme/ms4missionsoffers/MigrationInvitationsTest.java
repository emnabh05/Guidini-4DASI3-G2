package com.guideme.ms4missionsoffers;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import java.sql.DriverManager;
import java.sql.SQLException;
import static org.junit.jupiter.api.Assertions.*;

class MigrationInvitationsTest {
    @Test
    void conserveLaNegociationEtAutoriseLesCandidaturesApresDeuxDemarrages() throws SQLException {
        try (var db = DriverManager.getConnection("jdbc:h2:mem:migrationInvitations");
             var sql = db.createStatement()) {
            sql.execute("""
                CREATE TABLE invitations (id BIGINT PRIMARY KEY, statut VARCHAR(32), tarif_final NUMERIC,
                    origine_invitation VARCHAR(255) CHECK (origine_invitation IN ('MANUELLE','AUTOMATIQUE','DEPUIS_OFFRE')))
                """);
            sql.execute("INSERT INTO invitations VALUES(2,'EN_NEGOCIATION',NULL,'DEPUIS_OFFRE')");
            var schema = new ClassPathResource("schema.sql");
            ScriptUtils.executeSqlScript(db, schema);
            ScriptUtils.executeSqlScript(db, schema);
            try (var accord = db.prepareStatement("""
                UPDATE invitations SET origine_invitation=?, statut=?, tarif_final=?
                WHERE id=2 AND statut='EN_NEGOCIATION' AND origine_invitation='DEPUIS_OFFRE'
                """)) {
                accord.setString(1, "DEPUIS_OFFRE");
                accord.setString(2, "RETENUE");
                accord.setInt(3, 100);
                assertEquals(1, accord.executeUpdate());
            }
            assertEquals(1, sql.executeUpdate("INSERT INTO invitations(id, origine_invitation) VALUES(3,'SPONTANEE')"));
            assertEquals("23513", assertThrows(SQLException.class, () ->
                sql.executeUpdate("UPDATE invitations SET origine_invitation='INCONNUE' WHERE id=3")).getSQLState());
        }
    }
}
