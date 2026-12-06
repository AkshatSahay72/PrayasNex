import os
import uuid
from datetime import datetime, timezone
from database.db import Base, engine, SessionLocal
from backend.app.models.schema import (
    Student,
    Subject,
    Topic,
    Concept,
    Question,
    Note,
    StudentConceptProgress,
    PrerequisiteEdge,
    Lecture,
    LectureConceptSegment,
    TeacherSuggestion,
)


def seed_database(force_reset: bool = False):
    """
    Initializes schema and populates a rich, multi-subject curriculum
    (Mathematics, Computer Science, Machine Learning, Physics) with
    validated MCQs, KaTeX notes, prerequisite edges, and YouTube lectures.
    """
    if force_reset:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        # Guard against accidental re-seed if already populated and not force_reset
        if not force_reset and db.query(Subject).count() >= 4:
            seed_demo_lecture_if_missing(db)
            return

        # 1. Seed Demo Student & Demo Instructor
        demo_student = db.query(Student).filter(Student.id == "demo-student-1").first()
        if not demo_student:
            demo_student = Student(
                id="demo-student-1",
                name="Alex Rivera",
                email="alex@example.edu",
                role="student",
                xp=65,
                level=1,
                streak_days=3,
                mistakes_learned_from=1,
                created_at=datetime.now(timezone.utc),
            )
            db.add(demo_student)

        demo_teacher = db.query(Student).filter(Student.id == "teacher-demo-1").first()
        if not demo_teacher:
            demo_teacher = Student(
                id="teacher-demo-1",
                name="Demo Instructor",
                email="teacher@prayasnex.edu",
                role="teacher",
                created_at=datetime.now(timezone.utc),
            )
            db.add(demo_teacher)
            db.flush()

        demo_student.assigned_teacher_id = demo_teacher.id

        # 2. Multi-Subject Curriculum (School, College, & CS/AI)
        subjects_spec = [
            {
                "id": "subject.math",
                "name": "Mathematics",
                "description": "Core calculus and analytical foundations: limits, derivatives, and multivariable rates of change.",
                "icon": "Calculator",
                "topics": [
                    {
                        "id": "math.calculus",
                        "name": "Differential Calculus",
                        "description": "Understanding limits, instantaneous rates of change, and the chain rule.",
                        "order_index": 1,
                        "concepts": [
                            {
                                "id": "math.calculus.limits",
                                "name": "Limits & Continuity",
                                "description": "Behavior of a function as its input approaches a specific value.",
                                "order_index": 1,
                                "prereq": None,
                                "note": "# Limits & Continuity\n\nA **limit** describes the value a function $f(x)$ approaches as $x$ gets arbitrarily close to $a$:\n\n$$\\lim_{x \\to a} f(x) = L$$\n\n## Continuity\nA function is continuous at $x = a$ if:\n1. $f(a)$ is defined\n2. $\\lim_{x \\to a} f(x)$ exists\n3. $\\lim_{x \\to a} f(x) = f(a)$",
                                "questions": [
                                    ("What does $\\lim_{x \\to 2} (3x + 1)$ equal?", "B", [("A", "5"), ("B", "7"), ("C", "6"), ("D", "Undefined")], "Direct substitution gives $3(2) + 1 = 7$ since polynomials are continuous everywhere."),
                                    ("When is a function $f(x)$ continuous at $x = a$?", "A", [("A", "f(a) exists, the limit exists, and both are equal"), ("B", "f(a) equals zero"), ("C", "The derivative is positive"), ("D", "The function is linear")], "Continuity requires the function value and the two-sided limit at $a$ to match."),
                                    ("If left-hand limit $\\neq$ right-hand limit at $x=a$, then:", "C", [("A", "The limit is their average"), ("B", "f(a) must be 0"), ("C", "The two-sided limit does not exist"), ("D", "The function is differentiable")], "A two-sided limit exists only when left and right limits agree."),
                                ],
                            },
                            {
                                "id": "math.calculus.derivatives",
                                "name": "Derivatives & Rate of Change",
                                "description": "Instantaneous slope of a curve defined as the limit of the difference quotient.",
                                "order_index": 2,
                                "prereq": "math.calculus.limits",
                                "note": "# Derivatives & Rate of Change\n\nThe derivative measures instantaneous rate of change:\n\n$$f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}$$\n\n## Power Rule\nFor $f(x) = x^n$, the derivative is $f'(x) = n x^{n-1}$.",
                                "questions": [
                                    ("What is the derivative of $f(x) = x^3$?", "A", [("A", "3x^2"), ("B", "x^2"), ("C", "3x^3"), ("D", "x^4 / 4")], "By the power rule, bring down the exponent 3 and subtract 1: $3x^2$."),
                                    ("Geometrically, $f'(a)$ represents:", "C", [("A", "Area under the curve"), ("B", "y-intercept of f(x)"), ("C", "Slope of the tangent line at x = a"), ("D", "Average value on [0, a]")], "The derivative at a point equals the slope of the tangent line there."),
                                    ("What is the derivative of a constant $f(x) = 7$?", "B", [("A", "7"), ("B", "0"), ("C", "1"), ("D", "7x")], "A constant function never changes, so its rate of change is 0."),
                                ],
                            },
                            {
                                "id": "math.calculus.chain_rule",
                                "name": "Chain Rule & Composite Functions",
                                "description": "Differentiating nested functions by multiplying outer and inner derivatives.",
                                "order_index": 3,
                                "prereq": "math.calculus.derivatives",
                                "note": "# Chain Rule\n\nFor a composite function $h(x) = f(g(x))$:\n\n$$\\frac{d}{dx}[f(g(x))] = f'(g(x)) \\cdot g'(x)$$\n\nThis rule is the mathematical backbone of **backpropagation** in neural networks.",
                                "questions": [
                                    ("Using the chain rule, what is $\\frac{d}{dx}(3x + 2)^4$?", "B", [("A", "4(3x + 2)^3"), ("B", "12(3x + 2)^3"), ("C", "3(3x + 2)^3"), ("D", "12(3x + 2)^4")], "Outer derivative $4(3x+2)^3$ multiplied by inner derivative $3$ gives $12(3x+2)^3$."),
                                    ("Why is the chain rule essential in machine learning?", "A", [("A", "It computes gradients through layered functions in backpropagation"), ("B", "It sorts training datasets"), ("C", "It normalizes pixel values"), ("D", "It replaces matrix multiplication")], "Backpropagation repeatedly applies the chain rule across network layers."),
                                    ("For $y = \\sin(x^2)$, $\\frac{dy}{dx}$ equals:", "D", [("A", "\\cos(x^2)"), ("B", "2x \\sin(x^2)"), ("C", "\\cos(2x)"), ("D", "2x \\cos(x^2)")], "Differentiating $\\sin(u)$ gives $\\cos(u)$ times $u' = 2x$."),
                                ],
                            },
                        ],
                    }
                ],
            },
            {
                "id": "subject.cs",
                "name": "Computer Science",
                "description": "Essential algorithms and data structures for efficient problem solving.",
                "icon": "Code2",
                "topics": [
                    {
                        "id": "cs.algorithms",
                        "name": "Algorithms & Complexity",
                        "description": "Big-O notation, recursion, and divide-and-conquer search.",
                        "order_index": 1,
                        "concepts": [
                            {
                                "id": "cs.algorithms.big_o",
                                "name": "Time Complexity & Big-O",
                                "description": "Analyzing how algorithm runtime scales with input size n.",
                                "order_index": 1,
                                "prereq": None,
                                "note": "# Time Complexity & Big-O\n\nBig-O describes the upper bound of growth rate as input size $n \\to \\infty$:\n\n- $O(1)$: Constant time (hash lookup)\n- $O(\\log n)$: Logarithmic (binary search)\n- $O(n)$: Linear scan\n- $O(n^2)$: Nested loops over $n$ items",
                                "questions": [
                                    ("What is the time complexity of accessing an array element by index?", "A", [("A", "O(1)"), ("B", "O(n)"), ("C", "O(log n)"), ("D", "O(n^2)")], "Contiguous memory indexing takes constant $O(1)$ time."),
                                    ("Which Big-O class grows slowest as $n$ increases?", "C", [("A", "O(n)"), ("B", "O(n log n)"), ("C", "O(log n)"), ("D", "O(n^2)")], "Logarithmic growth $O(\\log n)$ scales far slower than linear or quadratic."),
                                    ("Two nested loops each running $n$ times typically have complexity:", "D", [("A", "O(n)"), ("B", "O(2n)"), ("C", "O(log n)"), ("D", "O(n^2)")], "$n \\times n$ operations yield $O(n^2)$."),
                                ],
                            },
                            {
                                "id": "cs.algorithms.binary_search",
                                "name": "Binary Search",
                                "description": "Divide-and-conquer search on sorted arrays in O(log n) time.",
                                "order_index": 2,
                                "prereq": "cs.algorithms.big_o",
                                "note": "# Binary Search\n\nBinary search repeatedly halves a **sorted** search interval $[low, high]$:\n\n$$mid = \\lfloor (low + high) / 2 \\rfloor$$\n\nEach comparison eliminates half of the remaining elements, yielding $O(\\log n)$ time.",
                                "questions": [
                                    ("What precondition is required for binary search?", "B", [("A", "The array must contain only positive numbers"), ("B", "The array must be sorted"), ("C", "The array length must be prime"), ("D", "Elements must be strings")], "Binary search relies on ordering to discard half the array each step."),
                                    ("How many comparisons at most does binary search need for 1,024 elements?", "A", [("A", "10-11"), ("B", "512"), ("C", "100"), ("D", "1,024")], "$\\log_2(1024) = 10$, so at most ~11 steps."),
                                    ("If `target < arr[mid]`, how should bounds update?", "C", [("A", "low = mid + 1"), ("B", "low = 0"), ("C", "high = mid - 1"), ("D", "Return -1 immediately")], "The target must lie in the left half, so `high = mid - 1`."),
                                ],
                            },
                        ],
                    }
                ],
            },
            {
                "id": "subject.ml",
                "name": "Machine Learning",
                "description": "Core foundations of statistical learning, loss functions, and iterative optimization.",
                "icon": "Brain",
                "topics": [
                    {
                        "id": "ml.optimization",
                        "name": "Optimization",
                        "description": "Mathematical techniques for minimizing loss functions and tuning model parameters.",
                        "order_index": 1,
                        "concepts": [
                            {
                                "id": "ml.optimization.gradient",
                                "name": "Gradient & Directional Derivatives",
                                "description": "Understanding the gradient vector as the direction of steepest ascent.",
                                "order_index": 1,
                                "prereq": "math.calculus.chain_rule",
                                "note": "# Gradient & Directional Derivatives\n\nFor a scalar function $f(x_1, \\dots, x_n)$, the gradient $\\nabla f$ is the vector of partial derivatives:\n\n$$\\nabla f(\\mathbf{x}) = \\left[ \\frac{\\partial f}{\\partial x_1}, \\dots, \\frac{\\partial f}{\\partial x_n} \\right]^T$$\n\n- $\\nabla f(\\mathbf{x})$ points in the direction of **steepest ascent**.\n- $-\\nabla f(\\mathbf{x})$ points in the direction of **steepest descent**.",
                                "questions": [
                                    ("Which direction does the gradient vector $\\nabla f(x)$ point?", "A", [("A", "Direction of steepest ascent"), ("B", "Direction of steepest descent"), ("C", "Parallel to the x-axis"), ("D", "Always toward zero")], "The gradient points in the direction of fastest function increase."),
                                    ("When $\\nabla f(x) = 0$, the point $x$ is:", "C", [("A", "Always a global minimum"), ("B", "Always undefined"), ("C", "A stationary point (min, max, or saddle)"), ("D", "At infinity")], "Zero gradient occurs at local minima, maxima, or saddle points."),
                                    ("To minimize a loss function, we step in the direction of:", "B", [("A", "+\\nabla L"), ("B", "-\\nabla L"), ("C", "1 / \\nabla L"), ("D", "0")], "Moving opposite the gradient decreases the loss most rapidly."),
                                ],
                            },
                            {
                                "id": "ml.optimization.learning_rate",
                                "name": "Learning Rate & Step Size",
                                "description": "Tuning step size alpha to balance convergence speed against numerical divergence.",
                                "order_index": 2,
                                "prereq": "ml.optimization.gradient",
                                "note": "# Learning Rate & Step Size\n\nThe learning rate $\\alpha$ scales each parameter update:\n\n$$\\theta_{t+1} = \\theta_t - \\alpha \\nabla L(\\theta_t)$$\n\n- **Too large:** overshoots the minimum and diverges.\n- **Too small:** converges very slowly.",
                                "questions": [
                                    ("What happens if the learning rate $\\alpha$ is too large?", "B", [("A", "Training stops immediately"), ("B", "Updates overshoot the minimum and may diverge"), ("C", "Gradients become zero"), ("D", "The dataset shrinks")], "Excessive step sizes bounce across the valley and diverge."),
                                    ("What happens if $\\alpha$ is too small?", "A", [("A", "Convergence becomes very slow"), ("B", "Loss explodes to infinity"), ("C", "Weights reset to zero"), ("D", "Overfitting disappears")], "Tiny steps require many iterations to reach the minimum."),
                                    ("In $\\theta_{t+1} = \\theta_t - \\alpha \\nabla L$, $\\alpha$ controls:", "D", [("A", "Batch size"), ("B", "Number of layers"), ("C", "Dataset split"), ("D", "Step size along the negative gradient")], "Alpha scales how far parameters move per update."),
                                ],
                            },
                            {
                                "id": "ml.optimization.gradient_descent",
                                "name": "Gradient Descent Algorithm",
                                "description": "Iterative first-order optimization algorithm for finding parameter local minima.",
                                "order_index": 3,
                                "prereq": "ml.optimization.learning_rate",
                                "note": "# Gradient Descent Algorithm\n\nGradient Descent iteratively updates parameters opposite the gradient of the loss:\n\n$$\\theta_{t+1} = \\theta_t - \\alpha \\nabla_\\theta J(\\theta_t)$$\n\n- **Batch GD:** uses all $N$ samples per step.\n- **Mini-batch SGD:** uses a small random subset for speed and scalability.",
                                "questions": [
                                    ("Why is Mini-Batch SGD preferred over full-batch GD on large datasets?", "C", [("A", "It requires no learning rate"), ("B", "It skips computing gradients"), ("C", "It computes fast approximate updates per mini-batch"), ("D", "It guarantees global optimality for non-convex loss")], "Mini-batches enable fast GPU-parallel updates without scanning the entire dataset per step."),
                                    ("Which component is required at every iteration of Gradient Descent?", "A", [("A", "Gradient of the loss with respect to parameters"), ("B", "Second-order Hessian inverse"), ("C", "Decision tree depth"), ("D", "K-means centroids")], "Gradient descent is a first-order method using $\\nabla_\\theta J(\\theta)$."),
                                    ("What does convergence mean in Gradient Descent?", "B", [("A", "Learning rate reaches 1.0"), ("B", "Updates stabilize near a minimum where gradient approaches zero"), ("C", "All weights equal 1"), ("D", "Training data is deleted")], "Near a minimum, $\\nabla J \\to 0$ and parameter updates stabilize."),
                                ],
                            },
                        ],
                    }
                ],
            },
            {
                "id": "subject.physics",
                "name": "Physics",
                "description": "Classical mechanics: motion, forces, and conservation laws.",
                "icon": "Atom",
                "topics": [
                    {
                        "id": "physics.mechanics",
                        "name": "Classical Mechanics",
                        "description": "Kinematics and Newton's laws of motion.",
                        "order_index": 1,
                        "concepts": [
                            {
                                "id": "physics.mechanics.kinematics",
                                "name": "Kinematics: Velocity & Acceleration",
                                "description": "Describing motion through position, velocity, and acceleration.",
                                "order_index": 1,
                                "prereq": None,
                                "note": "# Kinematics\n\n- **Velocity:** $v = \\frac{dx}{dt}$\n- **Acceleration:** $a = \\frac{dv}{dt}$\n\nWith constant acceleration $a$:\n$$v = v_0 + at, \\quad x = x_0 + v_0 t + \\frac{1}{2}at^2$$",
                                "questions": [
                                    ("If an object starts from rest ($v_0=0$) with $a = 4\\text{ m/s}^2$, what is $v$ after $3\\text{ s}$?", "B", [("A", "7 m/s"), ("B", "12 m/s"), ("C", "1.33 m/s"), ("D", "36 m/s")], "$v = 0 + 4 \\times 3 = 12\\text{ m/s}$."),
                                    ("Acceleration is defined as the rate of change of:", "A", [("A", "Velocity with respect to time"), ("B", "Mass with respect to volume"), ("C", "Force with respect to distance"), ("D", "Position with respect to mass")], "Acceleration $a = dv/dt$."),
                                    ("An object moving at constant velocity has acceleration equal to:", "C", [("A", "9.8 m/s^2"), ("B", "Its velocity"), ("C", "0 m/s^2"), ("D", "1 m/s^2")], "Constant velocity means $dv/dt = 0$."),
                                ],
                            },
                            {
                                "id": "physics.mechanics.newtons_laws",
                                "name": "Newton's Laws of Motion",
                                "description": "Inertia, F = ma, and action-reaction pairs.",
                                "order_index": 2,
                                "prereq": "physics.mechanics.kinematics",
                                "note": "# Newton's Laws of Motion\n\n1. **First Law (Inertia):** An object remains at rest or constant velocity unless acted on by a net force.\n2. **Second Law:** $\\mathbf{F}_{net} = m\\mathbf{a}$\n3. **Third Law:** Every action has an equal and opposite reaction.",
                                "questions": [
                                    ("A $5\\text{ kg}$ mass accelerates at $2\\text{ m/s}^2$. What is the net force?", "C", [("A", "2.5 N"), ("B", "7 N"), ("C", "10 N"), ("D", "25 N")], "By $F = ma$, $5 \\times 2 = 10\\text{ N}$."),
                                    ("Newton's First Law is also known as the law of:", "A", [("A", "Inertia"), ("B", "Gravity"), ("C", "Thermodynamics"), ("D", "Conservation of charge")], "Inertia is the tendency of matter to resist changes in motion."),
                                    ("If net force on an object is zero, its velocity:", "B", [("A", "Must be zero"), ("B", "Remains constant"), ("C", "Increases linearly"), ("D", "Reverses direction")], "Zero net force implies zero acceleration, so velocity stays constant."),
                                ],
                            },
                        ],
                    }
                ],
            },
        ]

        for s_spec in subjects_spec:
            subj = db.query(Subject).filter(Subject.id == s_spec["id"]).first()
            if not subj:
                subj = Subject(
                    id=s_spec["id"],
                    name=s_spec["name"],
                    description=s_spec["description"],
                    icon=s_spec["icon"],
                )
                db.add(subj)
                db.flush()

            for t_spec in s_spec["topics"]:
                top = db.query(Topic).filter(Topic.id == t_spec["id"]).first()
                if not top:
                    top = Topic(
                        id=t_spec["id"],
                        subject_id=subj.id,
                        name=t_spec["name"],
                        description=t_spec["description"],
                        order_index=t_spec["order_index"],
                    )
                    db.add(top)
                    db.flush()

                for c_spec in t_spec["concepts"]:
                    con = db.query(Concept).filter(Concept.id == c_spec["id"]).first()
                    if not con:
                        con = Concept(
                            id=c_spec["id"],
                            topic_id=top.id,
                            name=c_spec["name"],
                            description=c_spec["description"],
                            order_index=c_spec["order_index"],
                            prerequisite_concept_id=c_spec["prereq"],
                        )
                        db.add(con)
                        db.flush()

                    if not db.query(Note).filter(Note.id == f"note.{con.id}").first():
                        db.add(Note(
                            id=f"note.{con.id}",
                            concept_id=con.id,
                            title=f"Study Guide: {con.name}",
                            markdown_content=c_spec["note"],
                            is_ai_generated=False,
                            is_fact_verified=True,
                        ))

                    for idx, (q_text, corr, opts, expl) in enumerate(c_spec["questions"], start=1):
                        qid = f"q.{con.id}.{idx}"
                        if not db.query(Question).filter(Question.id == qid).first():
                            db.add(Question(
                                id=qid,
                                concept_id=con.id,
                                question_text=q_text,
                                options=[{"id": oid, "text": otxt} for oid, otxt in opts],
                                correct_option=corr,
                                explanation=expl,
                                difficulty="medium" if idx == 2 else ("easy" if idx == 1 else "hard"),
                                is_ai_generated=False,
                                is_validated=True,
                                created_at=datetime.now(timezone.utc),
                            ))

        db.flush()

        # Demo student progress ONLY for demo-student-1 (new accounts start completely clean!)
        demo_prog = [
            ("prog-demo-1", "ml.optimization.gradient", 5, 5, 1.0, 0.92, "strong"),
            ("prog-demo-2", "ml.optimization.learning_rate", 5, 3, 0.6, 0.58, "needs_practice"),
            ("prog-demo-3", "math.calculus.limits", 3, 3, 1.0, 0.88, "strong"),
        ]
        for pid, cid, att, corr, ms, bkt, st in demo_prog:
            if not db.query(StudentConceptProgress).filter(StudentConceptProgress.id == pid).first():
                db.add(StudentConceptProgress(
                    id=pid,
                    student_id=demo_student.id,
                    concept_id=cid,
                    attempts_count=att,
                    correct_count=corr,
                    mastery_score=ms,
                    bkt_mastery=bkt,
                    baseline_score=ms,
                    status=st,
                    last_updated=datetime.now(timezone.utc),
                ))

        db.commit()
        seed_demo_lecture_if_missing(db)
        print("Database seeded cleanly with 4 subjects, 10 concepts, 30 MCQs, and timestamped lectures.")

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise e
    finally:
        db.close()


def seed_demo_lecture_if_missing(db=None):
    """Ensures weighted prerequisite edges, demo mentor, and multi-subject lectures exist."""
    close_after = False
    if db is None:
        db = SessionLocal()
        close_after = True

    try:
        demo_teacher = db.query(Student).filter(Student.id == "teacher-demo-1").first()
        if not demo_teacher:
            demo_teacher = Student(
                id="teacher-demo-1",
                name="Demo Instructor",
                email="teacher@prayasnex.edu",
                role="teacher",
            )
            db.add(demo_teacher)
            db.flush()
        elif demo_teacher.name != "Demo Instructor":
            demo_teacher.name = "Demo Instructor"

        demo_stu = db.query(Student).filter(Student.id == "demo-student-1").first()
        if demo_stu and not demo_stu.assigned_teacher_id:
            demo_stu.assigned_teacher_id = demo_teacher.id

        if demo_stu and not db.query(TeacherSuggestion).filter(TeacherSuggestion.student_id == demo_stu.id).first():
            if db.query(Concept).filter(Concept.id == "ml.optimization.learning_rate").first():
                db.add(TeacherSuggestion(
                    id="sug-demo-1",
                    teacher_id=demo_teacher.id,
                    student_id=demo_stu.id,
                    concept_id="ml.optimization.learning_rate",
                    message="Focus on the 7:00-11:20 Learning Rate clip before attempting Gradient Descent.",
                    priority="high",
                    is_completed=False,
                ))

        # Sync PrerequisiteEdge weights
        concepts = db.query(Concept).filter(Concept.prerequisite_concept_id.isnot(None)).all()
        for c in concepts:
            eid = f"edge.{c.prerequisite_concept_id}->{c.id}"
            if not db.query(PrerequisiteEdge).filter(PrerequisiteEdge.id == eid).first():
                db.add(PrerequisiteEdge(
                    id=eid,
                    prerequisite_concept_id=c.prerequisite_concept_id,
                    target_concept_id=c.id,
                    weight=0.85,
                    is_expert_validated=True,
                    validated_by="Curriculum Expert",
                ))

        # Seed lectures across subjects
        lectures_spec = [
            {
                "id": "lec-demo-math-calc",
                "topic_id": "math.calculus",
                "title": "The Essence of Calculus: Limits, Derivatives & Chain Rule",
                "vid": "WUvTyaaNkzM",
                "duration": 1020.0,
                "segments": [
                    ("math.calculus.limits", 0.0, 300.0, "Approaching values and continuity in functions.", "As dx approaches zero, the secant slope approaches the true tangent limit.", ["lim_{x->a} f(x) = L"]),
                    ("math.calculus.derivatives", 300.0, 660.0, "Instantaneous rate of change and power rule.", "The derivative df/dx measures sensitivity of output to tiny input changes.", ["f'(x) = lim_{h->0} (f(x+h)-f(x))/h"]),
                    ("math.calculus.chain_rule", 660.0, 1020.0, "Differentiating composite functions via the chain rule.", "Multiply outer and inner derivatives to propagate rates of change.", ["d/dx[f(g(x))] = f'(g(x)) * g'(x)"]),
                ],
            },
            {
                "id": "lec-demo-cs-algo",
                "topic_id": "cs.algorithms",
                "title": "Big-O Complexity & Binary Search Explained",
                "vid": "D6xFXW4c6xQ",
                "duration": 720.0,
                "segments": [
                    ("cs.algorithms.big_o", 0.0, 360.0, "Asymptotic runtime growth with Big-O notation.", "Big-O captures worst-case scaling as input size n grows.", ["O(1) < O(log n) < O(n) < O(n^2)"]),
                    ("cs.algorithms.binary_search", 360.0, 720.0, "Halving sorted search spaces in O(log n) time.", "Compare the midpoint and discard half of the sorted array each step.", ["mid = floor((low + high) / 2)"]),
                ],
            },
            {
                "id": "lec-demo-3b1b-gd",
                "topic_id": "ml.optimization",
                "title": "Gradient Descent & How Neural Networks Learn (3Blue1Brown)",
                "vid": "IHZwWFHWa-w",
                "duration": 1260.0,
                "segments": [
                    ("ml.optimization.gradient", 0.0, 360.0, "Gradient vector as direction of steepest ascent.", "We compute partial derivatives to find the direction of steepest ascent and step opposite.", ["grad f(x) = [df/dx_1, ..., df/dx_n]^T"]),
                    ("ml.optimization.learning_rate", 420.0, 680.0, "Learning rate alpha scales step size.", "Too large overshoots the minimum; too small converges slowly.", ["theta_{t+1} = theta_t - alpha * grad L(theta_t)"]),
                    ("ml.optimization.gradient_descent", 180.0, 960.0, "Iterative optimization with mini-batch SGD.", "Stochastic mini-batches estimate the gradient efficiently on large datasets.", ["theta_{t+1} = theta_t - alpha * grad J(theta_t)"]),
                ],
            },
        ]

        for lspec in lectures_spec:
            topic = db.query(Topic).filter(Topic.id == lspec["topic_id"]).first()
            if not topic:
                continue
            if not db.query(Lecture).filter(Lecture.id == lspec["id"]).first():
                url = f"https://www.youtube.com/watch?v={lspec['vid']}"
                transcript = [
                    {"start": s[1], "end": s[2], "text": s[4], "confidence": 0.95}
                    for s in lspec["segments"]
                ]
                db.add(Lecture(
                    id=lspec["id"],
                    topic_id=topic.id,
                    title=lspec["title"],
                    youtube_video_id=lspec["vid"],
                    youtube_url=url,
                    duration_seconds=lspec["duration"],
                    transcript_json=transcript,
                    is_whisper_transcribed=True,
                ))
                db.flush()
                for cid, t0, t1, summ, exc, formulas in lspec["segments"]:
                    if db.query(Concept).filter(Concept.id == cid).first():
                        db.add(LectureConceptSegment(
                            id=f"seg-{cid.replace('.', '-')}",
                            lecture_id=lspec["id"],
                            concept_id=cid,
                            t_start=t0,
                            t_end=t1,
                            summary=summ,
                            transcript_excerpt=exc,
                            key_formulas=formulas,
                            supplementary_resources=[
                                {"title": f"Jump to {int(t0)}s in Lecture", "url": f"{url}&t={int(t0)}s", "type": "video_clip"}
                            ],
                            is_expert_validated=True,
                        ))
        db.commit()
    finally:
        if close_after:
            db.close()


if __name__ == "__main__":
    seed_database(force_reset=True)
