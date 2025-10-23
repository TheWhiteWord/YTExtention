/**
 * Test Fixtures for Connection Discovery Phase 7
 * 
 * Provides 20 diverse test videos covering all connection types:
 * - Thematic (shared tags/categories)
 * - Sequential (part 1, 2, 3 series)
 * - Complementary (different perspectives on same topic)
 * - Same-creator (same channel)
 */

export const testVideos = [
  // 1-2: Sequential series (Python decorators)
  {
    id: "video-python-decorators-intro",
    videoEntryId: "entry-python-decorators-intro",
    youtubeId: "YT-python-decorators-intro",
    title: "Python Decorators Introduction - Part 1",
    summary: "Explains Python decorators fundamentals with practical examples. Covers function wrapping, @ syntax, and common use cases for logging and authentication.",
    notes: "Great for beginners. Clear examples.",
    tags: ["python", "tutorial", "decorators", "beginner"],
    categories: ["Education", "Programming"],
    channel: "CodeAcademy",
    channelId: "UC-code-academy",
    duration: 600, // 10 min
    publishedAt: "2024-01-15T10:00:00Z"
  },
  {
    id: "video-advanced-decorators",
    videoEntryId: "entry-advanced-decorators",
    youtubeId: "YT-advanced-decorators",
    title: "Advanced Python Decorators - Part 2",
    summary: "Advanced decorator patterns including class decorators, decorator factories, and chaining. Builds on Part 1 concepts.",
    notes: "Requires basic knowledge from Part 1",
    tags: ["python", "advanced", "decorators"],
    categories: ["Education", "Programming"],
    channel: "CodeAcademy",
    channelId: "UC-code-academy",
    duration: 900, // 15 min
    publishedAt: "2024-01-22T10:00:00Z"
  },

  // 3-4: Thematic connection (Python testing)
  {
    id: "video-pytest-basics",
    videoEntryId: "entry-pytest-basics",
    youtubeId: "YT-pytest-basics",
    title: "Pytest Testing Framework Basics",
    summary: "Introduction to pytest framework for Python testing. Covers fixtures, assertions, and test organization.",
    notes: "Essential for Python developers",
    tags: ["python", "testing", "pytest", "tutorial"],
    categories: ["Education", "Programming"],
    channel: "TestMasters",
    channelId: "UC-test-masters",
    duration: 1200, // 20 min
    publishedAt: "2024-02-01T14:00:00Z"
  },
  {
    id: "video-unittest-python",
    videoEntryId: "entry-unittest-python",
    youtubeId: "YT-unittest-python",
    title: "Python unittest Library Deep Dive",
    summary: "Comprehensive guide to Python's built-in unittest library. Covers test cases, test suites, and mocking.",
    notes: "Alternative to pytest",
    tags: ["python", "testing", "unittest"],
    categories: ["Education", "Programming"],
    channel: "PythonPro",
    channelId: "UC-python-pro",
    duration: 1500, // 25 min
    publishedAt: "2024-02-05T16:00:00Z"
  },

  // 5-7: Complementary (web frameworks - different perspectives)
  {
    id: "video-flask-intro",
    videoEntryId: "entry-flask-intro",
    youtubeId: "YT-flask-intro",
    title: "Flask Web Framework for Beginners",
    summary: "Learn Flask, a micro web framework for Python. Covers routing, templates, and database integration with SQLAlchemy.",
    notes: "Lightweight framework, great for APIs",
    tags: ["python", "flask", "web", "tutorial"],
    categories: ["Education", "Web Development"],
    channel: "WebDevAcademy",
    channelId: "UC-webdev-academy",
    duration: 1800, // 30 min
    publishedAt: "2024-03-01T10:00:00Z"
  },
  {
    id: "video-django-intro",
    videoEntryId: "entry-django-intro",
    youtubeId: "YT-django-intro",
    title: "Django Full-Stack Framework Overview",
    summary: "Introduction to Django, a batteries-included web framework for Python. Covers ORM, admin interface, and authentication.",
    notes: "More opinionated than Flask, great for large apps",
    tags: ["python", "django", "web", "tutorial"],
    categories: ["Education", "Web Development"],
    channel: "DjangoExperts",
    channelId: "UC-django-experts",
    duration: 2400, // 40 min
    publishedAt: "2024-03-05T12:00:00Z"
  },
  {
    id: "video-fastapi-modern",
    videoEntryId: "entry-fastapi-modern",
    youtubeId: "YT-fastapi-modern",
    title: "FastAPI - Modern Python Web Framework",
    summary: "Learn FastAPI, a modern async web framework for building APIs with Python 3.7+. Covers async/await, type hints, and automatic API documentation.",
    notes: "Best for APIs, fastest Python framework",
    tags: ["python", "fastapi", "web", "async", "api"],
    categories: ["Education", "Web Development"],
    channel: "ModernPython",
    channelId: "UC-modern-python",
    duration: 2100, // 35 min
    publishedAt: "2024-03-10T14:00:00Z"
  },

  // 8-10: Same-creator series (JavaScript by TechTutor)
  {
    id: "video-js-promises",
    videoEntryId: "entry-js-promises",
    youtubeId: "YT-js-promises",
    title: "JavaScript Promises Explained",
    summary: "Master JavaScript promises for async programming. Covers Promise API, chaining, error handling, and Promise.all().",
    notes: "Foundation for async/await",
    tags: ["javascript", "promises", "async", "tutorial"],
    categories: ["Education", "Programming"],
    channel: "TechTutor",
    channelId: "UC-tech-tutor",
    duration: 1350, // 22.5 min
    publishedAt: "2024-04-01T10:00:00Z"
  },
  {
    id: "video-js-async-await",
    videoEntryId: "entry-js-async-await",
    youtubeId: "YT-js-async-await",
    title: "Async/Await in JavaScript",
    summary: "Learn modern async programming with async/await syntax. Covers error handling, parallel execution, and common patterns.",
    notes: "Builds on promises knowledge",
    tags: ["javascript", "async", "await", "tutorial"],
    categories: ["Education", "Programming"],
    channel: "TechTutor",
    channelId: "UC-tech-tutor",
    duration: 1620, // 27 min
    publishedAt: "2024-04-08T10:00:00Z"
  },
  {
    id: "video-js-generators",
    videoEntryId: "entry-js-generators",
    youtubeId: "YT-js-generators",
    title: "JavaScript Generators and Iterators",
    summary: "Deep dive into JavaScript generators and iterators. Covers yield, generator functions, and advanced iteration patterns.",
    notes: "Advanced topic, requires solid JS foundation",
    tags: ["javascript", "generators", "iterators", "advanced"],
    categories: ["Education", "Programming"],
    channel: "TechTutor",
    channelId: "UC-tech-tutor",
    duration: 1950, // 32.5 min
    publishedAt: "2024-04-15T10:00:00Z"
  },

  // 11-13: Thematic (data science)
  {
    id: "video-numpy-basics",
    videoEntryId: "entry-numpy-basics",
    youtubeId: "YT-numpy-basics",
    title: "NumPy Fundamentals for Data Science",
    summary: "Introduction to NumPy for numerical computing in Python. Covers arrays, broadcasting, indexing, and basic operations.",
    notes: "Essential for data science",
    tags: ["python", "numpy", "data-science", "tutorial"],
    categories: ["Education", "Data Science"],
    channel: "DataSchool",
    channelId: "UC-data-school",
    duration: 1800, // 30 min
    publishedAt: "2024-05-01T10:00:00Z"
  },
  {
    id: "video-pandas-intro",
    videoEntryId: "entry-pandas-intro",
    youtubeId: "YT-pandas-intro",
    title: "Pandas for Data Analysis",
    summary: "Learn pandas library for data manipulation and analysis. Covers DataFrames, Series, groupby operations, and data cleaning.",
    notes: "Built on NumPy, must-know for data analysis",
    tags: ["python", "pandas", "data-science", "data-analysis"],
    categories: ["Education", "Data Science"],
    channel: "DataSchool",
    channelId: "UC-data-school",
    duration: 2700, // 45 min
    publishedAt: "2024-05-05T10:00:00Z"
  },
  {
    id: "video-matplotlib-viz",
    videoEntryId: "entry-matplotlib-viz",
    youtubeId: "YT-matplotlib-viz",
    title: "Data Visualization with Matplotlib",
    summary: "Create beautiful visualizations with Matplotlib. Covers line plots, bar charts, scatter plots, and customization.",
    notes: "Works well with pandas DataFrames",
    tags: ["python", "matplotlib", "visualization", "data-science"],
    categories: ["Education", "Data Science"],
    channel: "VizMasters",
    channelId: "UC-viz-masters",
    duration: 2100, // 35 min
    publishedAt: "2024-05-10T10:00:00Z"
  },

  // 14-16: Sequential series (React tutorial)
  {
    id: "video-react-basics-p1",
    videoEntryId: "entry-react-basics-p1",
    youtubeId: "YT-react-basics-p1",
    title: "React Basics - Part 1: Components",
    summary: "Introduction to React component-based architecture. Covers JSX, props, and functional components.",
    notes: "Start here for React",
    tags: ["react", "javascript", "frontend", "tutorial", "beginner"],
    categories: ["Education", "Web Development"],
    channel: "ReactMaster",
    channelId: "UC-react-master",
    duration: 1500, // 25 min
    publishedAt: "2024-06-01T10:00:00Z"
  },
  {
    id: "video-react-basics-p2",
    videoEntryId: "entry-react-basics-p2",
    youtubeId: "YT-react-basics-p2",
    title: "React Basics - Part 2: State and Hooks",
    summary: "Learn React state management with hooks. Covers useState, useEffect, and component lifecycle.",
    notes: "Continues from Part 1",
    tags: ["react", "javascript", "hooks", "state", "tutorial"],
    categories: ["Education", "Web Development"],
    channel: "ReactMaster",
    channelId: "UC-react-master",
    duration: 1800, // 30 min
    publishedAt: "2024-06-08T10:00:00Z"
  },
  {
    id: "video-react-basics-p3",
    videoEntryId: "entry-react-basics-p3",
    youtubeId: "YT-react-basics-p3",
    title: "React Basics - Part 3: Advanced Patterns",
    summary: "Advanced React patterns including context API, custom hooks, and performance optimization with useMemo and useCallback.",
    notes: "Final part of basics series",
    tags: ["react", "javascript", "hooks", "advanced", "performance"],
    categories: ["Education", "Web Development"],
    channel: "ReactMaster",
    channelId: "UC-react-master",
    duration: 2400, // 40 min
    publishedAt: "2024-06-15T10:00:00Z"
  },

  // 17-18: Complementary (Docker perspectives)
  {
    id: "video-docker-basics",
    videoEntryId: "entry-docker-basics",
    youtubeId: "YT-docker-basics",
    title: "Docker Containers for Beginners",
    summary: "Introduction to Docker containerization. Covers images, containers, Dockerfile, and basic commands.",
    notes: "DevOps essential",
    tags: ["docker", "containers", "devops", "tutorial"],
    categories: ["Education", "DevOps"],
    channel: "DevOpsGuru",
    channelId: "UC-devops-guru",
    duration: 2100, // 35 min
    publishedAt: "2024-07-01T10:00:00Z"
  },
  {
    id: "video-kubernetes-intro",
    videoEntryId: "entry-kubernetes-intro",
    youtubeId: "YT-kubernetes-intro",
    title: "Kubernetes Orchestration Overview",
    summary: "Learn Kubernetes for container orchestration. Covers pods, services, deployments, and scaling strategies.",
    notes: "Next step after Docker",
    tags: ["kubernetes", "containers", "orchestration", "devops"],
    categories: ["Education", "DevOps"],
    channel: "CloudArchitect",
    channelId: "UC-cloud-architect",
    duration: 2700, // 45 min
    publishedAt: "2024-07-05T10:00:00Z"
  },

  // 19-20: Thematic (machine learning)
  {
    id: "video-ml-intro",
    videoEntryId: "entry-ml-intro",
    youtubeId: "YT-ml-intro",
    title: "Machine Learning Fundamentals",
    summary: "Introduction to machine learning concepts. Covers supervised/unsupervised learning, model training, and evaluation metrics.",
    notes: "Good overview for beginners",
    tags: ["machine-learning", "ai", "python", "tutorial"],
    categories: ["Education", "Data Science"],
    channel: "AISchool",
    channelId: "UC-ai-school",
    duration: 3000, // 50 min
    publishedAt: "2024-08-01T10:00:00Z"
  },
  {
    id: "video-scikit-learn",
    videoEntryId: "entry-scikit-learn",
    youtubeId: "YT-scikit-learn",
    title: "Scikit-Learn for Machine Learning",
    summary: "Practical machine learning with scikit-learn library. Covers classification, regression, clustering, and model selection.",
    notes: "Hands-on ML in Python",
    tags: ["python", "scikit-learn", "machine-learning", "tutorial"],
    categories: ["Education", "Data Science"],
    channel: "MLPractical",
    channelId: "UC-ml-practical",
    duration: 3300, // 55 min
    publishedAt: "2024-08-05T10:00:00Z"
  }
];

/**
 * Helper function to get videos by connection type
 */
export function getVideosByConnectionType(type) {
  switch (type) {
    case "sequential":
      // Videos that are part of series
      return testVideos.filter(v => 
        v.title.includes("Part") || 
        v.notes?.includes("Part") ||
        v.notes?.includes("Continues from") ||
        v.notes?.includes("Builds on")
      );
    
    case "same-creator":
      // Videos from same channel
      const channels = {};
      testVideos.forEach(v => {
        if (!channels[v.channelId]) channels[v.channelId] = [];
        channels[v.channelId].push(v);
      });
      return Object.values(channels).filter(vids => vids.length > 1).flat();
    
    case "thematic":
      // Videos with shared tags (at least 2 common tags)
      return testVideos.filter((v, i) => {
        return testVideos.some((other, j) => {
          if (i === j) return false;
          const commonTags = v.tags.filter(tag => other.tags.includes(tag));
          return commonTags.length >= 2;
        });
      });
    
    case "complementary":
      // Videos with different perspectives (same category, different channels)
      const byCategory = {};
      testVideos.forEach(v => {
        v.categories.forEach(cat => {
          if (!byCategory[cat]) byCategory[cat] = [];
          byCategory[cat].push(v);
        });
      });
      return Object.values(byCategory)
        .filter(vids => vids.length > 1 && new Set(vids.map(v => v.channelId)).size > 1)
        .flat();
    
    default:
      return testVideos;
  }
}

/**
 * Helper function to get expected connections for a video
 */
export function getExpectedConnections(videoId) {
  const video = testVideos.find(v => v.id === videoId);
  if (!video) return [];
  
  const connections = [];
  
  testVideos.forEach(other => {
    if (other.id === videoId) return;
    
    // Sequential (part series, same channel)
    if (video.channelId === other.channelId && 
        (video.title.includes("Part") || other.title.includes("Part"))) {
      connections.push({
        targetVideoId: other.id,
        connectionType: "sequential",
        expectedConfidence: 0.9
      });
    }
    
    // Same-creator (same channel, not sequential)
    else if (video.channelId === other.channelId) {
      connections.push({
        targetVideoId: other.id,
        connectionType: "same-creator",
        expectedConfidence: 0.7
      });
    }
    
    // Thematic (shared tags)
    const commonTags = video.tags.filter(tag => other.tags.includes(tag));
    if (commonTags.length >= 2) {
      connections.push({
        targetVideoId: other.id,
        connectionType: "thematic",
        expectedConfidence: 0.5 + (commonTags.length * 0.1),
        matchedTags: commonTags
      });
    }
    
    // Complementary (same category, different channel, few shared tags)
    const commonCats = video.categories.filter(cat => other.categories.includes(cat));
    if (commonCats.length > 0 && video.channelId !== other.channelId && commonTags.length <= 1) {
      connections.push({
        targetVideoId: other.id,
        connectionType: "complementary",
        expectedConfidence: 0.6,
        matchedCategories: commonCats
      });
    }
  });
  
  return connections;
}

/**
 * Export all 20 videos and helper functions
 */
export default {
  testVideos,
  getVideosByConnectionType,
  getExpectedConnections
};
