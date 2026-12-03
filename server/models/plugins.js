/** Shared schema options: expose `id`, hide `_id`/`__v` and any private fields in JSON. */
export const baseOptions = {
  timestamps: true,
  toJSON: {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret) {
      ret.id = ret._id?.toString();
      delete ret._id;
      delete ret.passwordHash;
      delete ret.inviteTokenHash;
      return ret;
    },
  },
};
