/**
 * SproutPlay - App Registry
 * Central registry for all mini-apps available in the hub
 */

const AppRegistry = (function() {
  // Internal storage for registered apps
  let apps = [];
  
  /**
   * Register a new mini-app
   * @param {Object} app - The mini-app metadata
   */
  function register(app) {
    // Validate required fields
    if (!app.id || !app.name || !app.icon) {
      console.error('AppRegistry: Missing required fields (id, name, icon)', app);
      return false;
    }
    
    // Check for duplicate ID
    const exists = apps.find(a => a.id === app.id);
    if (exists) {
      console.warn('AppRegistry: App with ID already exists:', app.id);
      return false;
    }
    
    // Set defaults
    const completeApp = {
      enabled: true,
      placeholder: true,
      backgroundColor: '#4ECDC4',
      description: '',
      path: '',
      ...app
    };
    
    apps.push(completeApp);
    return true;
  }
  
  /**
   * Get all registered apps
   * @returns {Array} Array of enabled mini-apps
   */
  function getAll() {
    return apps.filter(app => app.enabled);
  }
  
  /**
   * Get a specific app by ID
   * @param {string} id - The app ID
   * @returns {Object|undefined} The app metadata or undefined
   */
  function getById(id) {
    return apps.find(app => app.id === id);
  }
  
  /**
   * Launch an app by ID
   * @param {string} id - The app ID to launch
   * @returns {Object|null} The app metadata or null if not found
   */
  function launch(id) {
    const app = getById(id);
    if (!app) {
      console.error('AppRegistry: App not found:', id);
      return null;
    }
    
    if (!app.enabled) {
      console.warn('AppRegistry: App is disabled:', id);
      return null;
    }
    
    return app;
  }
  
  /**
   * Initialize registry with default apps
   */
  function init() {
    // Register Paint as the first real app
    register({
      id: 'paint',
      name: 'Paint',
      icon: '🎨',
      description: 'Draw and paint with colors',
      backgroundColor: 'color-1',
      placeholder: false,
      path: 'paint/index.html'
    });

    // Register ABC Letters as a real app
    register({
      id: 'abc',
      name: 'ABC',
      icon: '🔤',
      description: 'Learn letters and build words!',
      backgroundColor: 'color-3',
      placeholder: false,
      path: 'abc/index.html'
    });

    // Register Memory Game as a real app
    register({
      id: 'memory',
      name: 'Memory',
      icon: '🧠',
      description: 'Match the emoji pairs!',
      backgroundColor: 'color-5',
      placeholder: false,
      path: 'memory/index.html'
    });

    register({
      id: 'monster',
      name: 'Feed the Monster',
      icon: '🐲',
      description: 'Count and feed the hungry monster!',
      backgroundColor: 'color-6',
      placeholder: false,
      path: 'monster/index.html'
    });

    // Register Space Hero as a real app
    register({
      id: 'space',
      name: 'Space Hero',
      icon: '🚀',
      description: 'Bounce the star to clear space junk!',
      backgroundColor: 'color-2',
      placeholder: false,
      path: 'space/index.html'
    });

    // Register Piano Play as a real app
    register({
      id: 'piano',
      name: 'Piano Play',
      icon: '🎹',
      description: 'Tap the keys and make music!',
      backgroundColor: 'color-4',
      placeholder: false,
      path: 'piano/index.html'
    });

    register({
      id: 'tracer',
      name: 'Tracer',
      icon: '✏️',
      description: 'Trace numbers and letters!',
      backgroundColor: 'color-5',
      placeholder: false,
      path: 'tracer/index.html'
    });

    register({
      id: 'rhyme',
      name: 'Rhyme Match',
      icon: '🎶',
      description: 'Find the word that rhymes!',
      backgroundColor: 'color-3',
      placeholder: false,
      path: 'rhyme/index.html'
    });

    register({
      id: 'feelings',
      name: 'Feelings',
      icon: '😊',
      description: 'How does Sam feel?',
      backgroundColor: 'color-4',
      placeholder: false,
      path: 'feelings/index.html'
    });

  }
  
  // Public API
  return {
    register,
    getAll,
    getById,
    launch,
    init
  };
})();

// Auto-initialize on load
document.addEventListener('DOMContentLoaded', function() {
  AppRegistry.init();
});
