-- A set is under the subject most of its questions have; there is no 'Mixed'
-- any more (@ree/shared mainSubject). Sets saved as Mixed get theirs: a tie
-- goes to board order (Mathematics, ESAS, EE), as there.
UPDATE "AssignedExam" e SET "subject" = m.subject
FROM (
    SELECT DISTINCT ON (x.id) x.id, x.subject
    FROM (
        SELECT a.id,
            CASE
                WHEN q."subject" IN ('Math', 'Mathematics') THEN 'Mathematics'
                WHEN q."subject" IN ('ESAS', 'Engineering Sciences and Allied Subjects') THEN 'ESAS'
                ELSE 'EE'
            END AS subject,
            count(*) AS n
        FROM "AssignedExam" a
        CROSS JOIN LATERAL unnest(a."questionIds") AS u(id)
        JOIN "Question" q ON q.id = u.id
        WHERE a."subject" = 'Mixed'
        GROUP BY 1, 2
    ) x
    ORDER BY x.id, x.n DESC, array_position(ARRAY['Mathematics', 'ESAS', 'EE'], x.subject)
) m
WHERE e.id = m.id;
