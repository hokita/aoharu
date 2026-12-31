import bpy


def export_glb(path, image_format='AUTO'):
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_def_bones=True,
        export_extras=False,
        export_cameras=False,
        export_lights=False,
        export_yup=True,
        export_apply=False,
        export_morph=False,
        export_attributes=True,
        export_force_sampling=True,
        export_image_format=image_format,
        export_copyright='aoharu',
    )
