package com.guideme.ms6posts.repository;

import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.enums.StatutPost;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PostRepository extends JpaRepository<Post, Long> {

    List<Post> findAllByOrderByDateCreationDesc();

    List<Post> findByStatutOrderByDateCreationDesc(StatutPost statut);

    List<Post> findByIdAuteurOrderByDateCreationDesc(Long idAuteur);

    List<Post> findByIdAuteurAndStatutOrderByDateCreationDesc(Long idAuteur, StatutPost statut);

    List<Post> findByIdAuteurNotAndStatutOrderByDateCreationDesc(Long idAuteur, StatutPost statut);

    @Query("select p from Post p where p.statut = com.guideme.ms6posts.enums.StatutPost.PUBLIE or p.idAuteur = :viewerId order by p.dateCreation desc")
    List<Post> findFeedVisiblePour(@Param("viewerId") Long viewerId);
}
