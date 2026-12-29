package com.guideme.ms4missionsoffers;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import java.sql.DriverManager;
import java.sql.SQLException;
import static org.junit.jupiter.api.Assertions.*;

class MigrationInvitationsTest {
    @Test
    void valideLesOriginesApresFermetureDeLaConnexionDeMigration() throws SQLException {
        String url = "jdbc:h2:mem:renouvellementInvitations";
        try (var application = DriverManager.getConnection(url);
             var sql = application.createStatement()) {
            sql.execute("""
                CREATE TABLE invitations (statut VARCHAR(255), origine_invitation VARCHAR(255),
                    CONSTRAINT ck_invitations_origine CHECK
                    (origine_invitation IN ('MANUELLE','AUTOMATIQUE','DEPUIS_OFFRE','SPONTANEE')))
                """);
            sql.execute("INSERT INTO invitations(statut) VALUES ('ANNULEE')");
            for (int i = 0; i < 2; i++) {
                try (var migration = DriverManager.getConnection(url)) {
                    ScriptUtils.executeSqlScript(migration, new ClassPathResource("schema.sql"));
                    try (var ddl = migration.createStatement()) {
                        ddl.execute("ALTER TABLE invitations ALTER COLUMN statut SET DATA TYPE VARCHAR(255)");
                    }
                }
                assertEquals(4, sql.executeUpdate("""
                    INSERT INTO invitations(origine_invitation)
                    VALUES ('AUTOMATIQUE'), ('MANUELLE'), ('DEPUIS_OFFRE'), ('SPONTANEE')
                    """));
                assertEquals("23513", assertThrows(SQLException.class, () ->
                    sql.executeUpdate("INSERT INTO invitations(origine_invitation) VALUES ('INCONNUE')")).getSQLState());
            }
        }
    }

    @Test
    void conserveAncienVehiculeEtAutoriseUnSecond() throws SQLException {
        try (var db = DriverManager.getConnection("jdbc:h2:mem:migrationParc");
             var sql = db.createStatement()) {
            sql.execute("CREATE TABLE vehicules (chauffeur BIGINT PRIMARY KEY, photo CLOB)");
            sql.execute("INSERT INTO vehicules VALUES(42,'image')");
            var schema = new ClassPathResource("schema.sql");
            ScriptUtils.executeSqlScript(db, schema);
            sql.execute("INSERT INTO vehicules(chauffeur,photo) VALUES(42,'autre')");
            ScriptUtils.executeSqlScript(db, schema);
            try (var r = sql.executeQuery("SELECT count(distinct id), min(photo = 'image' OR photo = 'autre') FROM vehicules WHERE chauffeur=42")) {
                assertTrue(r.next());
                assertEquals(2, r.getInt(1));
                assertTrue(r.getBoolean(2));
            }
        }
    }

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
