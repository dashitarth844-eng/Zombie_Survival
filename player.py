
import pygame
import math
import os


# ==================================================
# CHARACTER ARCHETYPES
# ==================================================

CHARACTER_ARCHETYPES = {
    "Soldier": {
        "description": "Balanced combat specialist",
        "max_health": 100,
        "speed": 4.0,
        "bullet_damage": 20,
        "shoot_cooldown": 280,
        "dash_cooldown": 2200,
        "accent": (65, 145, 240),
    },

    "Survivor": {
        "description": "Fast survivor with improved mobility",
        "max_health": 85,
        "speed": 4.8,
        "bullet_damage": 18,
        "shoot_cooldown": 240,
        "dash_cooldown": 1800,
        "accent": (70, 210, 110),
    },
}


# ==================================================
# PLAYER CLASS
# ==================================================

class Player:

    def __init__(
        self,
        x,
        y,
        player_name="Player",
        character_type="Soldier"
    ):

        # --------------------------------------------------
        # CHARACTER SELECTION
        # --------------------------------------------------

        if character_type not in CHARACTER_ARCHETYPES:
            character_type = "Soldier"

        self.character_type = character_type
        self.player_name = player_name

        stats = CHARACTER_ARCHETYPES[character_type]

        # --------------------------------------------------
        # POSITION
        # --------------------------------------------------

        self.x = float(x)
        self.y = float(y)

        self.width = 48
        self.height = 48
        self.radius = 20

        # --------------------------------------------------
        # CHARACTER STATS
        # --------------------------------------------------

        self.speed = stats["speed"]

        self.max_health = stats["max_health"]
        self.health = float(self.max_health)

        self.bullet_damage = stats["bullet_damage"]
        self.shoot_cooldown = stats["shoot_cooldown"]

        self.accent = stats["accent"]

        # --------------------------------------------------
        # SHIELD
        # --------------------------------------------------

        self.shield = 0

        # --------------------------------------------------
        # SCRAP
        # --------------------------------------------------

        self.scrap = 0

        # --------------------------------------------------
        # AIMING
        # --------------------------------------------------

        self.angle = 0

        # --------------------------------------------------
        # MOVEMENT
        # --------------------------------------------------

        self.velocity_x = 0
        self.velocity_y = 0

        # --------------------------------------------------
        # DASH SYSTEM
        # --------------------------------------------------

        self.dash_duration = 180

        self.dash_cooldown = stats["dash_cooldown"]

        self.last_dash_time = -10000

        self.dash_until = 0

        self.dash_direction_x = 0
        self.dash_direction_y = 0

        self.dash_distance_speed = 12

        # --------------------------------------------------
        # POWER-UPS
        # --------------------------------------------------

        self.rapid_fire_until = 0
        self.spread_shot_until = 0

        # --------------------------------------------------
        # CHARACTER IMAGE
        # --------------------------------------------------

        base_dir = os.path.dirname(os.path.abspath(__file__))

        character_folder = os.path.join(
            base_dir,
            "assets",
            "characters"
        )

        # Accept both the correct spelling and the filename currently
        # shown in your Explorer ("soilder.png").
        character_files = {
            "Soldier": ("soldier.png", "soilder.png"),
            "Survivor": ("survivor.png",),
        }

        fallback_files = ("player.png",)
        self.original_image = None
        loaded_path = None

        # Try the selected character's possible filenames in order.
        for filename in character_files[character_type]:
            character_path = os.path.join(character_folder, filename)
            try:
                self.original_image = pygame.image.load(
                    character_path
                ).convert_alpha()
                loaded_path = character_path
                print(f"Loaded character: {character_type} ({filename})")
                break
            except (pygame.error, FileNotFoundError, OSError):
                continue

        # If the selected character image is unavailable, try player.png.
        if self.original_image is None:
            for filename in fallback_files:
                fallback_path = os.path.join(character_folder, filename)
                try:
                    self.original_image = pygame.image.load(
                        fallback_path
                    ).convert_alpha()
                    loaded_path = fallback_path
                    print(f"Loaded fallback player image: {filename}")
                    break
                except (pygame.error, FileNotFoundError, OSError):
                    continue

        if self.original_image is None:
            print(
                "Player image not found. Checked soldier.png, soilder.png, "
                "survivor.png and player.png. Using temporary fallback graphics."
            )

        # Resize character image
        if self.original_image is not None:

            self.original_image = pygame.transform.smoothscale(
                self.original_image,
                (self.width, self.height)
            )

        self.image = self.original_image


    # ==================================================
    # MOVEMENT
    # ==================================================

    def move(self, active_play_ms):

        keys = pygame.key.get_pressed()

        self.velocity_x = 0
        self.velocity_y = 0

        # WASD and arrow key support

        if keys[pygame.K_w] or keys[pygame.K_UP]:
            self.velocity_y = -1

        if keys[pygame.K_s] or keys[pygame.K_DOWN]:
            self.velocity_y = 1

        if keys[pygame.K_a] or keys[pygame.K_LEFT]:
            self.velocity_x = -1

        if keys[pygame.K_d] or keys[pygame.K_RIGHT]:
            self.velocity_x = 1

        # Prevent diagonal movement from being faster

        if self.velocity_x != 0 and self.velocity_y != 0:

            self.velocity_x *= 0.7071
            self.velocity_y *= 0.7071

        # Normal movement

        self.x += self.velocity_x * self.speed
        self.y += self.velocity_y * self.speed

        # Dash movement

        if active_play_ms < self.dash_until:

            self.x += self.dash_direction_x * self.dash_distance_speed
            self.y += self.dash_direction_y * self.dash_distance_speed


    # ==================================================
    # SCREEN BOUNDARIES
    # ==================================================

    def keep_inside_screen(self, screen_width, screen_height):

        half_width = self.width // 2
        half_height = self.height // 2

        self.x = max(
            half_width,
            min(screen_width - half_width, self.x)
        )

        self.y = max(
            half_height,
            min(screen_height - half_height, self.y)
        )


    # ==================================================
    # AIMING
    # ==================================================

    def update_aim(self, mouse_pos):

        mouse_x, mouse_y = mouse_pos

        dx = mouse_x - self.x
        dy = mouse_y - self.y

        self.angle = math.atan2(dy, dx)


    def aim_at_mouse(self):

        self.update_aim(pygame.mouse.get_pos())


    # ==================================================
    # DASH
    # ==================================================

    def try_dash(self, active_play_ms):

        if (
            active_play_ms - self.last_dash_time
            < self.dash_cooldown
        ):
            return False

        keys = pygame.key.get_pressed()

        dx = 0
        dy = 0

        if keys[pygame.K_w] or keys[pygame.K_UP]:
            dy -= 1

        if keys[pygame.K_s] or keys[pygame.K_DOWN]:
            dy += 1

        if keys[pygame.K_a] or keys[pygame.K_LEFT]:
            dx -= 1

        if keys[pygame.K_d] or keys[pygame.K_RIGHT]:
            dx += 1

        # If no movement key is pressed,
        # dash toward the mouse

        if dx == 0 and dy == 0:

            mouse_x, mouse_y = pygame.mouse.get_pos()

            dx = mouse_x - self.x
            dy = mouse_y - self.y

        distance = math.hypot(dx, dy)

        if distance == 0:
            return False

        self.dash_direction_x = dx / distance
        self.dash_direction_y = dy / distance

        self.last_dash_time = active_play_ms

        self.dash_until = (
            active_play_ms + self.dash_duration
        )

        return True


    def get_dash_progress(self, active_play_ms):

        elapsed = (
            active_play_ms - self.last_dash_time
        )

        if elapsed >= self.dash_cooldown:
            return 1.0

        return max(
            0.0,
            min(
                1.0,
                elapsed / self.dash_cooldown
            )
        )


    # ==================================================
    # SHOOTING
    # ==================================================

    def get_effective_shoot_cooldown(self, active_play_ms):

        cooldown = self.shoot_cooldown

        # Rapid fire power-up
        if active_play_ms < self.rapid_fire_until:

            cooldown = max(
                80,
                int(cooldown * 0.45)
            )

        return cooldown


    # ==================================================
    # SPREAD SHOT
    # ==================================================

    def has_spread_shot(self, active_play_ms):

        return (
            active_play_ms
            < self.spread_shot_until
        )


    # ==================================================
    # DAMAGE
    # ==================================================

    def take_damage(self, damage, current_time=None):

        damage = max(0, damage)

        # Shield absorbs damage first

        absorbed = min(self.shield, damage)

        self.shield -= absorbed

        remaining_damage = damage - absorbed

        self.health -= remaining_damage

        if self.health < 0:
            self.health = 0

        return remaining_damage


    # ==================================================
    # HEALING
    # ==================================================

    def heal(self, amount):

        self.health += amount

        if self.health > self.max_health:
            self.health = self.max_health


    # ==================================================
    # ALIVE CHECK
    # ==================================================

    def is_alive(self):

        return self.health > 0


    # ==================================================
    # POSITION
    # ==================================================

    def get_position(self):

        return self.x, self.y


    # ==================================================
    # DRAW PLAYER
    # ==================================================

    def draw(self, screen, active_play_ms=0):

        self.aim_at_mouse()

        # --------------------------------------------------
        # Sprite rendering
        # --------------------------------------------------

        if self.original_image is not None:

            # Convert radians to degrees.
            # Your supplied soldier sprite points to the RIGHT by default.
            # Rotate it to follow the mouse aim direction.
            rotation_angle = -math.degrees(self.angle)

            rotated_image = pygame.transform.rotate(
                self.original_image,
                rotation_angle
            )

            rotated_rect = rotated_image.get_rect(
                center=(
                    int(self.x),
                    int(self.y)
                )
            )

            screen.blit(
                rotated_image,
                rotated_rect
            )

        else:

            # Fallback graphics if image is missing

            pygame.draw.circle(
                screen,
                self.accent,
                (int(self.x), int(self.y)),
                self.radius
            )

            pygame.draw.circle(
                screen,
                (255, 255, 255),
                (int(self.x), int(self.y)),
                self.radius,
                2
            )

        # --------------------------------------------------
        # Shield visual
        # --------------------------------------------------

        if self.shield > 0:

            pygame.draw.circle(
                screen,
                (70, 210, 230),
                (int(self.x), int(self.y)),
                self.radius + 8,
                2
            )

        # --------------------------------------------------
        # Dash visual effect
        # --------------------------------------------------

        if active_play_ms < self.dash_until:

            pygame.draw.circle(
                screen,
                (70, 210, 230),
                (int(self.x), int(self.y)),
                self.radius + 5,
                2
            )
