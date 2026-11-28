import api from '@/services/api'

const FEED_ENDPOINT = import.meta.env.VITE_POST_FEED_ENDPOINT || '/posts/feed'
const USER_POSTS_ENDPOINT_TEMPLATE = import.meta.env.VITE_POST_USER_ENDPOINT || '/posts/user/:userId'

const buildUserPostsEndpoint = (userId) =>
  USER_POSTS_ENDPOINT_TEMPLATE.replace(':userId', encodeURIComponent(String(userId)))

const resolvedEndpoints = {
  feed: null,
  byUser: null,
}

const unavailableEndpoints = {
  feed: false,
  byUser: false,
}

const unwrapDataPayload = (payload) => payload?.data || payload

const tryGetWithCachedFallback = async (key, candidateFactory) => {
  if (unavailableEndpoints[key]) {
    return []
  }

  const cachedCandidate = resolvedEndpoints[key] || candidateFactory

  if (cachedCandidate) {
    try {
      return await cachedCandidate()
    } catch (error) {
      if (error?.status === 404) {
        unavailableEndpoints[key] = true
        resolvedEndpoints[key] = null
        return []
      }

      if (error?.status !== 404) {
        throw error
      }
      resolvedEndpoints[key] = null
    }
  }

  return []
}

/**
 * Post Service – API layer xử lý bài viết.
 * Gọi các endpoint: /posts/*
 */
const postService = {
  // Lấy danh sách bài viết (Newsfeed) – có phân trang
  getFeed: async (page = 1, limit = 10) =>
    tryGetWithCachedFallback('feed', () => api.get(FEED_ENDPOINT, { params: { page, limit } })),

  // Lấy bài viết theo ID
  getById: (postId) => api.get(`/posts/${postId}`),

  // Tìm kiếm bài viết
  searchPosts: (q, page = 1, limit = 10, options = {}) =>
    api.get('/posts/search', {
      params: { q, page, limit, ...options },
      timeout: Number(import.meta.env.VITE_AI_SEARCH_TIMEOUT_MS || 70000),
    }),

  // Lấy bài viết của 1 user cụ thể
  getByUser: async (userId, page = 1) => {
    if (!userId || userId === 'undefined' || userId === 'null') {
      return []
    }

    return tryGetWithCachedFallback(
      'byUser',
      () => api.get(buildUserPostsEndpoint(userId), { params: { page } })
    )
  },

  // Đăng status (không ảnh)
  createStatus: ({ content, hashtags = [], visibility = 'public' }) =>
    api.post('/posts/status', {
      content,
      hashtags,
      visibility,
    }),

  // Đăng bài có ảnh
  createImages: (formData) =>
    api.post('/posts/images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // Tạo bài viết theo loại payload
  create: (payload) => {
    if (payload instanceof FormData) {
      return postService.createImages(payload)
    }

    return postService.createStatus(payload)
  },

  // Cập nhật bài viết
  update: (postId, data) => api.patch(`/posts/${postId}`, data),

  // Soft delete bài viết (backend sẽ xóa cứng theo lịch)
  softDelete: (postId, groupId = null) => {
    const endpoint = groupId ? `/groups/${groupId}/posts/${postId}` : `/posts/${postId}`
    return api.delete(endpoint)
  },

  // Chia sẻ lại bài viết
  sharePost: (postId, payload = {}) =>
    api.post(`/posts/${postId}/share`, {
      content: payload?.content || '',
      visibility: payload?.visibility || 'public',
      hashtags: Array.isArray(payload?.hashtags) ? payload.hashtags : [],
    }),

  // Like bài viết
  likePost: async (postId, groupId = null) => {
    const endpoint = groupId ? `/groups/${groupId}/posts/${postId}/like` : `/posts/${postId}/like`
    const response = await api.post(endpoint)
    const data = unwrapDataPayload(response)
    return {
      postId: data?.postId || postId,
      likeCount: data?.likeCount,
      liked: data?.liked ?? true,
    }
  },

  // Bỏ like bài viết
  unlikePost: async (postId, groupId = null) => {
    const endpoint = groupId ? `/groups/${groupId}/posts/${postId}/like` : `/posts/${postId}/like`
    const response = await api.delete(endpoint)
    const data = unwrapDataPayload(response)
    return {
      postId: data?.postId || postId,
      likeCount: data?.likeCount,
      liked: data?.liked ?? false,
    }
  },

  // Toggle like theo trạng thái hiện tại
  toggleLike: (postId, isLiked, groupId = null) => (isLiked ? postService.unlikePost(postId, groupId) : postService.likePost(postId, groupId)),

  // Lấy danh sách comment của bài viết
  getComments: async (postId, groupId = null) => {
    try {
      const endpoint = groupId ? `/groups/${groupId}/posts/${postId}/comments` : `/posts/${postId}/comments`
      const response = await api.get(endpoint)
      const data = unwrapDataPayload(response)
      if (Array.isArray(data)) return data
      if (Array.isArray(data?.comments)) return data.comments
      if (data?.data && Array.isArray(data.data)) return data.data
      if (data?.data?.comments && Array.isArray(data.data.comments)) return data.data.comments
      return []
    } catch (error) {
      if (error?.status === 404) {
        // Fallback: Nếu không có endpoint GET comments riêng, lấy post detail và trích xuất comments
        try {
          const detailEndpoint = groupId ? `/groups/${groupId}/posts/${postId}` : `/posts/${postId}`
          const postResponse = await api.get(detailEndpoint)
          const postData = unwrapDataPayload(postResponse) || postResponse
          const fromPost = postData?.comments || postData?.post?.comments
          if (Array.isArray(fromPost)) return fromPost
          return []
        } catch (_innerErr) {
          // Backend may not expose both endpoints; keep silent and return empty comments.
        }
      }
      throw error
    }
  },

  // Thêm comment
  addComment: async (postId, content, replyTo = null, groupId = null) => {
    const endpoint = groupId ? `/groups/${groupId}/posts/${postId}/comments` : `/posts/${postId}/comments`
    const response = await api.post(endpoint, { content, replyTo })
    const data = unwrapDataPayload(response)
    return {
      postId: data?.postId || postId,
      comment: data?.comment || null,
      commentCount: data?.commentCount,
    }
  },

  // Xóa comment
  deleteComment: async (postId, commentId, groupId = null) => {
    const endpoint = groupId ? `/groups/${groupId}/posts/${postId}/comments/${commentId}` : `/posts/${postId}/comments/${commentId}`
    const response = await api.delete(endpoint)
    const data = unwrapDataPayload(response)
    return {
      postId: data?.postId || postId,
      commentId,
      commentCount: data?.commentCount,
    }
  },

  // ──── AI Feature ────
  // Gửi ảnh để AI sinh caption & hashtag
  generateContentUpload: async (formData) => {
    const aiTimeout = Number(import.meta.env.VITE_AI_TIMEOUT_MS || 90000)
    const config = {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: aiTimeout,
    }
    return api.post('/ai/generate-content-upload', formData, config)
  },

  // Alias giữ tương thích ngược với code cũ
  generateCaption: (formData) => postService.generateContentUpload(formData),

  // Lưu / Bỏ lưu bài viết (Bookmark)
  toggleSave: (postId) => api.post(`/posts/${postId}/bookmark`),

  // Lấy danh sách bài viết đã lưu
  getSaved: (page = 1, limit = 50) => api.get('/posts/bookmarks/my-bookmarks', { params: { page, limit } }),

  // Kiểm tra bài viết đã lưu chưa
  checkIsSaved: (postId) => api.get(`/posts/${postId}/bookmark`),
}

export default postService
