package com.guideme.ms6posts.repository;

import com.guideme.ms6posts.entity.Commentaire;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface CommentaireRepository extends JpaRepository<Commentaire, Long> {

    List<Commentaire> findByIdPostOrderByDateCreationAsc(Long idPost);

    List<Commentaire> findByIdCommentaireParent(Long idCommentaireParent);

    List<Commentaire> findByIdPost(Long idPost);

    long countByIdPost(Long idPost);

    @Query("select c.idPost, count(c) from Commentaire c where c.idPost in :postIds group by c.idPost")
    List<Object[]> compterParPosts(@Param("postIds") Collection<Long> postIds);
}
